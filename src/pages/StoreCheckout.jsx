import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CreditCard,
  FileText,
  Lock,
  PackageCheck,
  ShoppingBag,
  Trash2,
  Upload
} from 'lucide-react'

import { useStore } from '../context/StoreContext'
import { storeProducts, RESUME_MARKETS } from '../data/storeProducts'
import {
  CAREER_ADD_ONS,
  getCareerConfigurationPricing
} from '../data/careerServices'
import {
  RESUME_EXPERIENCE_LEVELS,
  RESUME_JOB_ROLES,
  RESUME_TYPES
} from '../data/resumeConfiguration'
import { formatStorePaise } from '../lib/storePricing'
import {
  formatStoreCustomerDocumentSize,
  getStoreCustomerDocumentError,
  getStoreCustomerDocumentMimeType,
  hashStoreCustomerDocument
} from '../lib/storeCustomerDocuments.mjs'
import { priceStoreCheckoutItems } from '../lib/storeCheckoutPricing.mjs'
import { createStoreCartEntry, getStoreEntryKey } from '../lib/storeCartEntries'
import {
  getCheckoutAttemptTokens,
  invokeStoreFunction,
  loadRazorpayCheckoutScript,
  storeOrderAccessToken
} from '../lib/storeCheckoutApi'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'

const CUSTOMER_REQUIREMENTS_SERVICES = {
  'career-fresher-resume': {
    name: 'Professional & Fresher Resume Services',
    prompt: 'Share your education, qualifications, skills, experience, achievements, target role, and preferred resume market.'
  },
  'career-linkedin-profile-services': {
    name: 'LinkedIn Profile Services',
    prompt: 'Share your LinkedIn profile URL, target roles, headline or summary preferences, skills, and experience to highlight.'
  },
  'career-resume-review-update-services': {
    name: 'Resume Review & Update Services',
    prompt: 'Describe what you would like reviewed or updated, your target roles, relevant experience, and any special instructions.'
  }
}

const initialCustomer = {
  fullName: '',
  email: '',
  phone: '',
  whatsapp: '',
  useSamePhoneForWhatsApp: false
}

function restoreCheckoutDraft(state) {
  const draft = state?.checkoutDraft
  if (!draft || typeof draft !== 'object') return null
  const customer = draft.customer && typeof draft.customer === 'object'
    ? draft.customer
    : {}
  const text = (value, maxLength) =>
    typeof value === 'string' ? value.slice(0, maxLength) : ''
  const deliveryMethod = ['whatsapp', 'email', 'both'].includes(draft.deliveryMethod)
    ? draft.deliveryMethod
    : 'email'

  return {
    customer: {
      fullName: text(customer.fullName, 120),
      email: text(customer.email, 254),
      phone: text(customer.phone, 24),
      whatsapp: text(customer.whatsapp, 24),
      useSamePhoneForWhatsApp: customer.useSamePhoneForWhatsApp === true
    },
    deliveryMethod,
    additionalRequirements: text(draft.additionalRequirements, 5000)
  }
}

function makeCheckoutItem(product) {
  const entry = product.cartEntry
  return {
    productId: product.id,
    productSlug: product.slug,
    packageId: entry.packageId,
    countryCode: entry.countryCode,
    resumeTypeId: entry.resumeTypeId,
    sectorId: entry.sectorId,
    industryId: entry.industryId,
    jobRoleId: entry.jobRoleId,
    otherJobRole: entry.otherJobRole,
    experienceLevelId: entry.experienceLevelId,
    addOnIds: entry.addOnIds,
    configuration: entry.configuration,
    quantity: entry.quantity
  }
}

function CheckoutInput({ label, hint, ...props }) {
  return (
    <label className="block text-sm font-medium">
      {label}
      {hint && <span className="ml-1 text-xs font-normal text-[var(--muted)]">{hint}</span>}
      <input
        {...props}
        className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm text-[var(--foreground)] outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
      />
    </label>
  )
}

function CheckoutTextarea({ label, ...props }) {
  return (
    <label className="block text-sm font-medium">
      {label}
      <textarea
        {...props}
        className="mt-2 min-h-28 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm text-[var(--foreground)] outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
      />
    </label>
  )
}

function selectionName(items, id) {
  return items.find((item) => item.id === id)?.name || null
}

function uploadFileWithProgress({ file, mimeType, signedUrl, onProgress }) {
  return new Promise((resolve, reject) => {
    const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
    const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
    if (!supabaseUrl || !anonKey || !supabase) {
      reject(new Error('Secure document upload is not configured.'))
      return
    }

    let targetUrl
    try {
      targetUrl = new URL(signedUrl)
      if (targetUrl.origin !== new URL(supabaseUrl).origin) {
        reject(new Error('The secure upload destination could not be verified.'))
        return
      }
    } catch {
      reject(new Error('The secure upload destination could not be verified.'))
      return
    }

    const xhr = new XMLHttpRequest()
    xhr.open('PUT', targetUrl.toString())
    xhr.timeout = 120000
    xhr.setRequestHeader('apikey', anonKey)
    xhr.setRequestHeader('authorization', `Bearer ${anonKey}`)
    xhr.setRequestHeader('cache-control', 'max-age=3600')
    xhr.setRequestHeader('content-type', mimeType)
    xhr.setRequestHeader('x-upsert', 'false')
    xhr.upload.addEventListener('progress', (event) => {
      if (event.lengthComputable && event.total > 0) {
        onProgress(Math.min(99, Math.round((event.loaded / event.total) * 100)))
      }
    })
    xhr.addEventListener('load', () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(100)
        resolve()
      } else {
        reject(new Error(
          xhr.status === 413
            ? 'The file exceeds the 10 MB upload limit.'
            : 'Secure document upload failed. Please try again.'
        ))
      }
    })
    xhr.addEventListener('error', () => {
      reject(new Error('Network error while uploading the document. Please try again.'))
    })
    xhr.addEventListener('timeout', () => {
      reject(new Error('Document upload timed out. Please try again.'))
    })
    xhr.send(file)
  })
}

function CheckoutOrderLine({ product, pricingItem }) {
  const [imageFailed, setImageFailed] = useState(false)
  const entry = product.cartEntry
  const packageOption = product.selectedPackage
  const countryName = RESUME_MARKETS.find(
    (market) => market.id === entry.countryCode
  )?.name
  const resumeType = selectionName(RESUME_TYPES, entry.resumeTypeId)
  const experience = selectionName(RESUME_EXPERIENCE_LEVELS, entry.experienceLevelId)
  const role = selectionName(RESUME_JOB_ROLES, entry.jobRoleId) || entry.otherJobRole
  const addOns = (entry.addOnIds || []).map((id) =>
    CAREER_ADD_ONS.find((addOn) => addOn.id === id)?.name || id
  )
  const servicePricing = getCareerConfigurationPricing(product, {
    ...entry,
    countryCode: entry.countryCode,
    packageId: entry.packageId
  })

  return (
    <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <div className="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] text-blue-500">
          {product.image && !imageFailed ? (
            <img
              src={product.image}
              alt=""
              className="h-full w-full object-cover"
              loading="lazy"
              onError={() => setImageFailed(true)}
            />
          ) : (
            <ShoppingBag size={21} aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-semibold leading-5">{product.name}</h3>
          <p className="mt-1 text-sm text-[var(--muted)]">{packageOption?.name || 'Selected package'}</p>
          {pricingItem?.pricingBreakdown?.deliveryEstimate && (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-[var(--muted)]">
              <PackageCheck size={14} className="shrink-0 text-blue-500" aria-hidden="true" />
              Estimated delivery: {pricingItem.pricingBreakdown.deliveryEstimate}
            </p>
          )}
        </div>
        <p className="shrink-0 text-right text-sm font-bold sm:text-base">
          {pricingItem ? formatStorePaise(pricingItem.totalPricePaise) : 'Unavailable'}
        </p>
      </div>

      <dl className="mt-4 grid gap-2 border-t border-[var(--border)] pt-4 text-xs text-[var(--muted)] sm:grid-cols-2">
        {countryName && <div><dt className="inline font-semibold">Target country: </dt><dd className="inline">{countryName}</dd></div>}
        {resumeType && <div><dt className="inline font-semibold">Resume type: </dt><dd className="inline">{resumeType}</dd></div>}
        {experience && <div><dt className="inline font-semibold">Experience: </dt><dd className="inline">{experience}</dd></div>}
        {role && <div><dt className="inline font-semibold">Target role: </dt><dd className="inline">{role}</dd></div>}
        {entry.configuration?.linkedinServiceOption && (
          <div>
            <dt className="inline font-semibold">LinkedIn: </dt>
            <dd className="inline">
              {entry.configuration.linkedinServiceOption === 'complete-setup'
                ? 'Complete profile setup'
                : 'Existing profile optimization'}
            </dd>
          </div>
        )}
        {entry.configuration?.serviceId && (
          <div><dt className="inline font-semibold">Service: </dt><dd className="inline">{packageOption?.name}</dd></div>
        )}
        {addOns.length > 0 && (
          <div className="sm:col-span-2">
            <dt className="inline font-semibold">Add-ons: </dt>
            <dd className="inline">{addOns.join(', ')}</dd>
          </div>
        )}
        <div>
          <dt className="inline font-semibold">Delivery speed: </dt>
          <dd className="inline">{entry.configuration?.deliverySpeed === 'priority' ? 'Priority' : 'Standard'}</dd>
        </div>
      </dl>

      {servicePricing?.lines?.length > 0 && (
        <ul className="mt-4 space-y-2 border-t border-[var(--border)] pt-4 text-xs">
          {servicePricing.lines.map((line) => (
            <li key={line.label} className="flex justify-between gap-3">
              <span className="text-[var(--muted)]">{line.label}</span>
              <span className="shrink-0 font-medium">
                {line.included ? 'Included' : formatStorePaise(line.amountPaise)}
              </span>
            </li>
          ))}
          {servicePricing.isProvisional && (
            <li className="flex items-start gap-2 rounded-lg bg-amber-500/10 p-3 text-amber-700 dark:text-amber-300">
              <AlertCircle size={15} className="mt-0.5 shrink-0" />
              <span>This professional ATS/Premium price is provisional and cannot be purchased online.</span>
            </li>
          )}
        </ul>
      )}
    </article>
  )
}

export default function StoreCheckout() {
  const { profile, isVerified } = useAuth()
  const location = useLocation()
  const navigate = useNavigate()
  const { cart, getCartProducts, removeFromCart } = useStore()
  const restoredDraft = restoreCheckoutDraft(location.state)
  const [customer, setCustomer] = useState(() => restoredDraft?.customer || initialCustomer)
  const [deliveryMethod, setDeliveryMethod] = useState(() => restoredDraft?.deliveryMethod || 'email')
  const [additionalRequirements, setAdditionalRequirements] = useState(
    () => restoredDraft?.additionalRequirements || ''
  )
  const [consent, setConsent] = useState({
    termsAccepted: false,
    privacyAccepted: false,
    cancellationRefundAccepted: false
  })
  const [availability, setAvailability] = useState({
    checking: true,
    enabled: false,
    reason: ''
  })
  const [checkoutStatus, setCheckoutStatus] = useState('')
  const [errorMessage, setErrorMessage] = useState('')
  const [isBusy, setIsBusy] = useState(false)
  const [supportingDocuments, setSupportingDocuments] = useState([])
  const [selectedDocumentServiceId, setSelectedDocumentServiceId] = useState('')
  const [documentOrderNumber, setDocumentOrderNumber] = useState('')
  const [documentError, setDocumentError] = useState('')
  const checkoutInFlight = useRef(false)
  const paymentResponseReceived = useRef(false)
  const paymentOutcomeHint = useRef(null)
  const razorpayInstance = useRef(null)

  useEffect(() => {
    if (!isVerified || !profile) return
    setCustomer((previous) => ({
      ...previous,
      fullName: previous.fullName || profile.fullName || '',
      email: previous.email || profile.email || '',
      phone: previous.phone || profile.mobilePhone || '',
      whatsapp: previous.whatsapp || profile.mobilePhone || ''
    }))
  }, [isVerified, profile])

  const cartProducts = useMemo(
    () => getCartProducts(storeProducts),
    [cart, getCartProducts]
  )
  const singleEntryKey = location.state?.checkoutScope === 'single'
    ? location.state.checkoutEntryKey
    : null
  const checkoutProducts = singleEntryKey
    ? cartProducts.filter((product) =>
        getStoreEntryKey(product.cartEntry) === singleEntryKey
      )
    : cartProducts
  const customerServiceProducts = [
    ...new Map(
      checkoutProducts
        .filter((product) =>
          Object.prototype.hasOwnProperty.call(CUSTOMER_REQUIREMENTS_SERVICES, product.id)
        )
        .map((product) => [product.id, product])
    ).values()
  ]
  const defaultDocumentServiceId =
    customerServiceProducts.some((product) => product.id === selectedDocumentServiceId)
      ? selectedDocumentServiceId
      : customerServiceProducts[0]?.id || ''
  const requirementsPlaceholder = customerServiceProducts.length === 0
    ? 'Share any information that will help us fulfill your selected service. Do not include passwords, OTPs, or confidential credentials.'
    : customerServiceProducts.length === 1
      ? CUSTOMER_REQUIREMENTS_SERVICES[customerServiceProducts[0].id].prompt
      : 'For the selected services, share relevant education, qualifications, skills, work experience, achievements, preferred roles, LinkedIn URLs, and any special instructions.'
  const hasMissingItems = singleEntryKey
    ? checkoutProducts.length !== 1
    : cart.length !== cartProducts.length
  const checkoutItems = checkoutProducts.map(makeCheckoutItem)
  const checkoutPricing = useMemo(() => {
    if (hasMissingItems || checkoutItems.length === 0) return null
    try {
      return {
        value: priceStoreCheckoutItems(checkoutItems),
        error: ''
      }
    } catch (error) {
      return {
        value: null,
        error: error?.message || 'One or more selected configurations cannot be purchased.'
      }
    }
  }, [checkoutItems, hasMissingItems])
  const pricing = checkoutPricing?.value || null

  useEffect(() => {
    let active = true
    invokeStoreFunction('store-payment-status')
      .then(({ data, error }) => {
        if (!active) return
        const enabled = !error && data?.enabled === true &&
          typeof data.publicKey === 'string' && data.publicKey.length > 0
        setAvailability({
          checking: false,
          enabled,
          reason: enabled
            ? ''
            : data?.reason || 'Payment availability could not be confirmed. Online payments remain disabled.'
        })
      })
      .catch(() => {
        if (!active) return
        setAvailability({
          checking: false,
          enabled: false,
          reason: 'Payment availability could not be confirmed. Online payments remain disabled.'
        })
      })
    return () => { active = false }
  }, [])

  useEffect(() => () => {
    if (razorpayInstance.current) {
      razorpayInstance.current.close()
      razorpayInstance.current = null
    }
  }, [])

  function updateCustomer(field, value) {
    setCustomer((previous) => ({
      ...previous,
      [field]: value,
      ...(field === 'phone' && previous.useSamePhoneForWhatsApp
        ? { whatsapp: value }
        : {})
    }))
  }

  function addSupportingDocuments(event) {
    const files = Array.from(event.target.files || [])
    const additions = []
    const errors = []
    let selectedCount = supportingDocuments.length
    for (const file of files) {
      const validationError = getStoreCustomerDocumentError(file, selectedCount)
      if (validationError) {
        errors.push(`${file.name}: ${validationError}`)
        continue
      }
      additions.push({
        id: crypto.randomUUID(),
        file,
        productId: defaultDocumentServiceId,
        mimeType: getStoreCustomerDocumentMimeType(file.name),
        status: 'selected',
        progress: 0,
        documentId: null
      })
      selectedCount += 1
    }
    if (additions.length > 0) {
      setSupportingDocuments((previous) => [...previous, ...additions])
    }
    setDocumentError(errors.join(' '))
    event.target.value = ''
  }

  async function removeSupportingDocument(document) {
    if (isBusy) return
    setDocumentError('')
    if (document.documentId && documentOrderNumber) {
      try {
        const tokens = await getCheckoutAttemptTokens(checkoutItems)
        const { data, error } = await invokeStoreFunction('store-customer-documents', {
          body: {
            action: 'remove',
            orderNumber: documentOrderNumber,
            documentId: document.documentId
          },
          headers: { 'X-Store-Order-Token': tokens.accessToken }
        })
        if (error || data?.ok !== true) {
          throw new Error(data?.error || 'The uploaded document could not be removed.')
        }
      } catch (error) {
        setDocumentError(error?.message || 'The uploaded document could not be removed.')
        return
      }
    }
    setSupportingDocuments((previous) =>
      previous.filter((item) => item.id !== document.id)
    )
  }

  async function uploadSupportingDocuments(orderNumber, accessToken) {
    if (supportingDocuments.length === 0) return
    setDocumentOrderNumber(orderNumber)
    setDocumentError('')

    for (const document of supportingDocuments) {
      if (document.status === 'uploaded') continue
      try {
        const contentSha256 = await hashStoreCustomerDocument(document.file)
        const prepared = await invokeStoreFunction('store-customer-documents', {
          body: {
            action: 'prepare-upload',
            orderNumber,
            productId: document.productId,
            clientUploadId: document.id,
            fileName: document.file.name,
            contentType: document.mimeType,
            fileSizeBytes: document.file.size,
            contentSha256
          },
          headers: { 'X-Store-Order-Token': accessToken }
        })
        if (prepared.error || !prepared.data) {
          throw new Error(
            prepared.data?.error ||
            prepared.error?.message ||
            'A secure upload could not be prepared.'
          )
        }
        const { documentId, uploadStatus, signedUrl } = prepared.data
        setSupportingDocuments((previous) => previous.map((item) =>
          item.id === document.id
            ? { ...item, documentId, status: uploadStatus === 'uploaded' ? 'uploaded' : 'uploading', progress: uploadStatus === 'uploaded' ? 100 : 0 }
            : item
        ))
        if (uploadStatus !== 'uploaded') {
          if (typeof signedUrl !== 'string') {
            throw new Error('The secure upload destination was not provided.')
          }
          await uploadFileWithProgress({
            file: document.file,
            mimeType: document.mimeType,
            signedUrl,
            onProgress: (progress) => setSupportingDocuments((previous) =>
              previous.map((item) =>
                item.id === document.id ? { ...item, progress } : item
              )
            )
          })
          const completed = await invokeStoreFunction('store-customer-documents', {
            body: {
              action: 'complete-upload',
              orderNumber,
              documentId
            },
            headers: { 'X-Store-Order-Token': accessToken }
          })
          if (completed.error || completed.data?.uploadStatus !== 'uploaded') {
            throw new Error(
              completed.data?.error ||
              completed.error?.message ||
              'The uploaded document could not be attached to the order.'
            )
          }
        }
        setSupportingDocuments((previous) => previous.map((item) =>
          item.id === document.id
            ? { ...item, documentId, status: 'uploaded', progress: 100 }
            : item
        ))
      } catch (error) {
        const message = error?.message || 'Document upload failed. Please retry.'
        setSupportingDocuments((previous) => previous.map((item) =>
          item.id === document.id ? { ...item, status: 'error' } : item
        ))
        setDocumentError(`${document.file.name}: ${message}`)
        throw new Error(`${document.file.name}: ${message}`)
      }
    }
  }

  function navigateToOrderStatus(orderNumber, accessToken, outcomeHint = null) {
    storeOrderAccessToken(orderNumber, accessToken)
    navigate(`/store/order/${encodeURIComponent(orderNumber)}`, {
      state: {
        checkoutDraft: {
          customer,
          deliveryMethod,
          additionalRequirements
        },
        outcomeHint
      }
    })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (
      !consent.termsAccepted ||
      !consent.privacyAccepted ||
      !consent.cancellationRefundAccepted
    ) {
      setErrorMessage('Please accept all three policies before continuing.')
      return
    }
    if (checkoutInFlight.current || !pricing || !availability.enabled) return
    checkoutInFlight.current = true
    paymentResponseReceived.current = false
    paymentOutcomeHint.current = null
    setIsBusy(true)
    setErrorMessage('')
    setCheckoutStatus('Preparing your secure order…')

    try {
      const tokens = await getCheckoutAttemptTokens(checkoutItems)
      const requestBody = {
        customer: {
          ...customer,
          whatsapp: customer.useSamePhoneForWhatsApp ? customer.phone : customer.whatsapp
        },
        deliveryMethod,
        additionalRequirements,
        consent,
        items: checkoutItems
      }
      const { data, error } = await invokeStoreFunction('store-create-order', {
        body: requestBody,
        headers: {
          'Idempotency-Key': tokens.idempotencyKey,
          'X-Store-Order-Token': tokens.accessToken
        }
      })
      if (error || !data) {
        throw new Error(data?.error || 'A secure payment order could not be created.')
      }
      if (data.orderNumber) {
        storeOrderAccessToken(data.orderNumber, tokens.accessToken)
      }
      try {
        await uploadSupportingDocuments(data.orderNumber, tokens.accessToken)
      } catch {
        setCheckoutStatus('Some optional documents could not be uploaded. Continuing securely without them…')
      }
      if (data.paymentStatus === 'verification_pending') {
        setCheckoutStatus(data.message || 'Payment order status is being reconciled.')
        navigateToOrderStatus(data.orderNumber, tokens.accessToken, 'pending')
        return
      }
      if (data.alreadyPaid || data.paymentStatus === 'paid') {
        navigateToOrderStatus(data.orderNumber, tokens.accessToken)
        return
      }
      if (
        typeof data.razorpayOrderId !== 'string' ||
        !Number.isSafeInteger(data.amountPaise) ||
        data.amountPaise !== pricing.totalPaise ||
        data.currency !== 'INR' ||
        typeof data.keyId !== 'string'
      ) {
        throw new Error('The secure payment order response was invalid.')
      }

      const Razorpay = await loadRazorpayCheckoutScript()
      const instance = new Razorpay({
        key: data.keyId,
        amount: data.amountPaise,
        currency: data.currency,
        name: 'Tech in Air',
        description: `Store order ${data.orderNumber}`,
        image: `${window.location.origin}/Logo/Tech%20in%20Air%20Logo.png`,
        order_id: data.razorpayOrderId,
        prefill: {
          name: customer.fullName.trim(),
          email: customer.email.trim(),
          contact: customer.phone.trim()
        },
        theme: { color: '#0068d9' },
        modal: {
          ondismiss: () => {
            if (paymentResponseReceived.current) return
            checkoutInFlight.current = false
            setIsBusy(false)
            setCheckoutStatus('Payment was cancelled. Your order remains pending.')
            razorpayInstance.current = null
            navigateToOrderStatus(
              data.orderNumber,
              tokens.accessToken,
              paymentOutcomeHint.current === 'failed' ? 'failed' : 'cancelled'
            )
          }
        },
        handler: async (response) => {
          paymentResponseReceived.current = true
          paymentOutcomeHint.current = 'verification'
          setCheckoutStatus('Verifying payment with Tech in Air…')
          try {
            const verification = await invokeStoreFunction('store-verify-payment', {
              body: {
                orderNumber: data.orderNumber,
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature
              },
              headers: { 'X-Store-Order-Token': tokens.accessToken }
            })
            if (verification.data?.paymentStatus === 'paid') {
              checkoutProducts.forEach((product) => removeFromCart(product.cartEntry))
              navigateToOrderStatus(data.orderNumber, tokens.accessToken)
              return
            }
            setCheckoutStatus(
              verification.data?.paymentStatus === 'authorized'
                ? 'Payment is authorized; capture verification is still pending.'
                : 'Payment verification is in progress. Do not retry until the order status updates.'
            )
          } catch {
            setCheckoutStatus('Payment was received and is being verified. Do not retry while verification is pending.')
          }
          navigateToOrderStatus(data.orderNumber, tokens.accessToken)
        }
      })
      instance.on('payment.failed', () => {
        paymentOutcomeHint.current = 'failed'
        setCheckoutStatus('Payment did not complete. Your order remains pending.')
      })
      razorpayInstance.current = instance
      instance.open()
    } catch (error) {
      paymentResponseReceived.current = false
      paymentOutcomeHint.current = null
      setErrorMessage(error?.message || 'Secure checkout could not be started.')
      setCheckoutStatus('')
      setIsBusy(false)
      checkoutInFlight.current = false
    }
  }

  const canSubmit = availability.enabled &&
    consent.termsAccepted &&
    consent.privacyAccepted &&
    consent.cancellationRefundAccepted &&
    Boolean(pricing) &&
    !hasMissingItems &&
    !isBusy

  return (
    <div className="mx-auto max-w-7xl px-4 pb-20 pt-8 sm:px-6 lg:px-8">
      <nav aria-label="Breadcrumb" className="mb-7 flex items-center gap-2 text-xs text-[var(--muted)]">
        <Link to="/store" className="hover:text-blue-500">Store</Link>
        <span>/</span>
        <Link to="/store/cart" className="hover:text-blue-500">Cart</Link>
        <span>/</span>
        <span aria-current="page">Checkout</span>
      </nav>

      <div className="mb-8 rounded-3xl border border-[var(--border)] bg-gradient-to-br from-blue-500/[0.08] via-[var(--card)] to-[var(--card)] p-5 sm:p-7">
        <p className="text-xs font-bold uppercase tracking-[0.18em] text-blue-500">Tech in Air Store</p>
        <div className="mt-2 flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Secure digital checkout</h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">
              Confirm your contact and delivery preferences, then review your selected digital service.
              No physical shipping address is required.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2 self-start rounded-full border border-[var(--border)] bg-[var(--card)] px-3 py-2 text-xs font-medium text-[var(--muted)] sm:self-auto">
            <Lock size={15} className="text-blue-500" aria-hidden="true" />
            Secure checkout
          </div>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        aria-busy={isBusy}
        className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.12fr)_minmax(360px,0.88fr)] lg:gap-8"
      >
        <section className="space-y-5">
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-7">
            <div className="mb-6">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-500">01 · Your details</p>
              <h2 className="mt-2 text-xl font-bold">Customer details</h2>
              <p className="mt-1 text-sm text-[var(--muted)]">Your details are sent only to the secure checkout backend when payments are enabled.</p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <CheckoutInput
                label="Full name"
                name="fullName"
                autoComplete="name"
                required
                minLength={2}
                maxLength={120}
                value={customer.fullName}
                onChange={(event) => updateCustomer('fullName', event.target.value)}
              />
              <CheckoutInput
                label="Email address"
                name="email"
                type="email"
                autoComplete="email"
                required
                maxLength={254}
                value={customer.email}
                onChange={(event) => updateCustomer('email', event.target.value)}
              />
              <CheckoutInput
                label="Phone number"
                hint="include country code, e.g. +91"
                name="phone"
                type="tel"
                autoComplete="tel"
                required
                maxLength={24}
                pattern="^\\+[1-9][0-9\\s().-]{7,24}$"
                value={customer.phone}
                onChange={(event) => updateCustomer('phone', event.target.value)}
              />
              <div>
                <CheckoutInput
                  label="WhatsApp number"
                  hint={deliveryMethod === 'whatsapp' || deliveryMethod === 'both' ? 'required for selected delivery' : 'optional'}
                  name="whatsapp"
                  type="tel"
                  autoComplete="tel"
                  required={(deliveryMethod === 'whatsapp' || deliveryMethod === 'both') && !customer.useSamePhoneForWhatsApp}
                  disabled={customer.useSamePhoneForWhatsApp}
                  maxLength={24}
                  pattern="^\\+[1-9][0-9\\s().-]{7,24}$"
                  value={customer.useSamePhoneForWhatsApp ? customer.phone : customer.whatsapp}
                  onChange={(event) => updateCustomer('whatsapp', event.target.value)}
                />
                <label className="mt-3 flex items-start gap-2 text-xs text-[var(--muted)]">
                  <input
                    type="checkbox"
                    className="mt-0.5 accent-blue-600"
                    checked={customer.useSamePhoneForWhatsApp}
                    onChange={(event) => {
                      const checked = event.target.checked
                      setCustomer((previous) => ({
                        ...previous,
                        useSamePhoneForWhatsApp: checked,
                        whatsapp: checked ? previous.phone : ''
                      }))
                    }}
                  />
                  <span>Use the same phone number for WhatsApp</span>
                </label>
              </div>
            </div>

            <fieldset className="mt-6">
              <legend className="text-sm font-semibold">Preferred digital delivery method</legend>
              <div className="mt-3 grid gap-2 sm:grid-cols-3">
                {[
                  ['whatsapp', 'WhatsApp'],
                  ['email', 'Email'],
                  ['both', 'WhatsApp and Email']
                ].map(([value, label]) => (
                  <label
                    key={value}
                    className={`flex cursor-pointer items-center gap-2 rounded-xl border p-3 text-sm ${
                      deliveryMethod === value
                        ? 'border-blue-500 bg-blue-500/10'
                        : 'border-[var(--border)]'
                    }`}
                  >
                    <input
                      type="radio"
                      name="deliveryMethod"
                      value={value}
                      checked={deliveryMethod === value}
                      onChange={() => setDeliveryMethod(value)}
                      className="accent-blue-600"
                    />
                    {label}
                  </label>
                ))}
              </div>
            </fieldset>

          </div>

          <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-7">
            <div className="mb-5">
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-500">02 · Service details</p>
              <h2 className="mt-2 text-xl font-bold">Your Requirements</h2>
              <p className="mt-1 text-sm leading-6 text-[var(--muted)]">
                Share helpful background for your selected service. Both options are completely optional.
              </p>
            </div>

            <CheckoutTextarea
              label="Additional Information (Optional)"
              name="additionalRequirements"
              maxLength={5000}
              value={additionalRequirements}
              onChange={(event) => setAdditionalRequirements(event.target.value)}
              placeholder={requirementsPlaceholder}
            />
            <p className="mt-2 text-xs text-[var(--muted)]">
              {additionalRequirements.length}/5000 characters. Never share passwords or one-time codes.
            </p>

            {customerServiceProducts.length > 0 && (
              <div className="mt-6 border-t border-[var(--border)] pt-6">
                <div className="text-sm font-medium">
                  <p>Upload Supporting Documents (Optional)</p>
                  <p className="mt-1 text-xs font-normal text-[var(--muted)]">
                    Add existing resumes, supporting documents, or relevant images. Up to five files, 10 MB each.
                  </p>
                  {customerServiceProducts.length > 1 && (
                    <select
                      value={defaultDocumentServiceId}
                      onChange={(event) => setSelectedDocumentServiceId(event.target.value)}
                      className="mt-3 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm text-[var(--foreground)] outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 sm:max-w-md"
                    >
                      {customerServiceProducts.map((product) => (
                        <option key={product.id} value={product.id}>{product.name}</option>
                      ))}
                    </select>
                  )}
                  {customerServiceProducts.length === 1 && (
                    <span className="mt-2 block text-xs font-medium text-[var(--foreground)]">
                      For: {customerServiceProducts[0].name}
                    </span>
                  )}
                </div>

                <label className="mt-4 flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-blue-500/50 bg-blue-500/[0.04] px-4 py-4 text-sm font-semibold text-blue-600 transition hover:bg-blue-500/10 dark:text-blue-300">
                  <Upload size={18} aria-hidden="true" />
                  Choose documents
                  <input
                    type="file"
                    className="sr-only"
                    accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png"
                    multiple
                    disabled={isBusy || supportingDocuments.length >= 5}
                    onChange={addSupportingDocuments}
                  />
                </label>
                <p className="mt-2 text-xs text-[var(--muted)]">
                  PDF, DOC, DOCX, JPG, JPEG, or PNG · {supportingDocuments.length}/5 files selected
                </p>

                {supportingDocuments.length > 0 && (
                  <ul className="mt-4 space-y-3">
                    {supportingDocuments.map((document) => (
                      <li
                        key={document.id}
                        className="flex items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3"
                      >
                        <FileText size={18} className="mt-0.5 shrink-0 text-blue-500" aria-hidden="true" />
                        <div className="min-w-0 flex-1">
                          <p className="break-all text-sm font-medium">{document.file.name}</p>
                          <p className="mt-1 text-xs text-[var(--muted)]">
                            {formatStoreCustomerDocumentSize(document.file.size)}
                            {' · '}
                            {CUSTOMER_REQUIREMENTS_SERVICES[document.productId]?.name}
                            {' · '}
                            {document.status === 'uploaded'
                              ? 'Uploaded securely'
                              : document.status === 'uploading'
                                ? `Uploading ${document.progress}%`
                                : document.status === 'error'
                                  ? 'Upload needs attention'
                                  : 'Ready to upload'}
                          </p>
                          {document.status === 'uploading' && (
                            <progress
                              className="mt-2 h-2 w-full accent-blue-600"
                              max="100"
                              value={document.progress}
                              aria-label={`Uploading ${document.file.name}`}
                            />
                          )}
                        </div>
                        <button
                          type="button"
                          aria-label={`Remove ${document.file.name}`}
                          disabled={isBusy}
                          onClick={() => removeSupportingDocument(document)}
                          className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[var(--muted)] transition hover:bg-red-500/10 hover:text-red-600 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          <Trash2 size={17} aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}

                {documentError && (
                  <p role="alert" className="mt-3 rounded-xl bg-red-500/10 p-3 text-sm text-red-600 dark:text-red-300">
                    {documentError}
                  </p>
                )}
              </div>
            )}

            <p className="mt-5 rounded-xl border border-blue-500/20 bg-blue-500/[0.06] p-4 text-xs leading-5 text-[var(--muted)]">
              <strong className="text-[var(--foreground)]">Privacy notice:</strong> Information and documents submitted here are private and will only be used to fulfill your order.
            </p>
          </div>

          <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-7">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-500">03 · Before you continue</p>
            <h2 className="mt-2 text-xl font-bold">Policies and consent</h2>
            <p className="mt-2 text-sm leading-6 text-[var(--muted)]">
              Review the Terms &amp; Conditions, Privacy Policy and Store cancellation policy before continuing. The accepted policy versions are recorded with your order.
            </p>
            <div className="mt-4 space-y-3 text-sm">
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  required
                  className="mt-1 accent-blue-600"
                  checked={consent.termsAccepted}
                  onChange={(event) => setConsent((previous) => ({ ...previous, termsAccepted: event.target.checked }))}
                />
                <span>I agree to the <Link className="font-semibold text-blue-500 underline" to="/terms-and-conditions" target="_blank" rel="noreferrer">Terms &amp; Conditions</Link>.</span>
              </label>
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  required
                  className="mt-1 accent-blue-600"
                  checked={consent.privacyAccepted}
                  onChange={(event) => setConsent((previous) => ({ ...previous, privacyAccepted: event.target.checked }))}
                />
                <span>I agree to the <Link className="font-semibold text-blue-500 underline" to="/privacy-policy" target="_blank" rel="noreferrer">Privacy Policy</Link>.</span>
              </label>
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  required
                  checked={consent.cancellationRefundAccepted}
                  className="mt-1 accent-blue-600"
                  onChange={(event) => setConsent((previous) => ({ ...previous, cancellationRefundAccepted: event.target.checked }))}
                />
                <span>I agree to the <Link className="font-semibold text-blue-500 underline" to="/no-refund-cancellation-policy" target="_blank" rel="noreferrer">No Refund and Cancellation Policy</Link>.</span>
              </label>
            </div>
            <div className="mt-5 flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-800 dark:text-amber-200">
              <AlertCircle size={18} className="mt-0.5 shrink-0" />
              <p>
                <strong>Policy acceptance does not activate payments.</strong> Checkout remains subject to secure backend payment readiness.
              </p>
            </div>
          </div>
        </section>

        <aside className="space-y-5 lg:sticky lg:top-24">
          <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-7">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-500">04 · Your selection</p>
                <h2 className="mt-2 text-xl font-bold">Order summary</h2>
              </div>
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-blue-500/10 text-blue-500">
                <ShoppingBag size={19} aria-hidden="true" />
              </span>
            </div>
            {checkoutProducts.length > 0 ? (
              <div className="mt-5 space-y-4">
                {checkoutProducts.map((product, index) => (
                  <CheckoutOrderLine
                    key={getStoreEntryKey(product.cartEntry)}
                    product={product}
                    pricingItem={pricing?.items[index]}
                  />
                ))}
              </div>
            ) : (
              <div className="mt-5 rounded-2xl border border-dashed border-[var(--border)] p-6 text-center">
                <p className="font-semibold">No valid items selected</p>
                <p className="mt-2 text-sm text-[var(--muted)]">
                  Return to the Store or Cart and select an available service configuration.
                </p>
                <Link to="/store" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-blue-500">
                  Explore Store <ArrowRight size={16} />
                </Link>
              </div>
            )}

            {hasMissingItems && checkoutProducts.length > 0 && (
              <p className="mt-4 rounded-xl bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300">
                Some Cart items are unavailable or unpublished. Remove them or review the Cart before continuing.
              </p>
            )}
            {checkoutPricing?.error && (
              <p className="mt-4 rounded-xl bg-amber-500/10 p-3 text-sm text-amber-700 dark:text-amber-300">
                {checkoutPricing.error}
              </p>
            )}

            <div className="my-6 border-t border-[var(--border)]" />
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-[var(--muted)]">Subtotal</dt>
                <dd className="font-semibold">{pricing ? formatStorePaise(pricing.subtotalPaise) : '—'}</dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[var(--muted)]">Discount</dt>
                <dd className="font-semibold">
                  {pricing
                    ? pricing.discountPaise > 0
                      ? `−${formatStorePaise(pricing.discountPaise)}`
                      : 'None applied'
                    : '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[var(--muted)]">Tax</dt>
                <dd className="font-semibold">
                  {pricing
                    ? pricing.taxPaise > 0
                      ? formatStorePaise(pricing.taxPaise)
                      : 'Not collected'
                    : '—'}
                </dd>
              </div>
              <div className="flex justify-between gap-4">
                <dt className="text-[var(--muted)]">Delivery preference</dt>
                <dd className="text-right font-semibold">
                  {deliveryMethod === 'both'
                    ? 'WhatsApp and Email'
                    : deliveryMethod === 'whatsapp'
                      ? 'WhatsApp'
                      : 'Email'}
                </dd>
              </div>
            </dl>
            <div className="mt-5 flex items-center justify-between gap-4 border-t border-[var(--border)] pt-5">
              <span className="font-semibold">Total payable</span>
              <span className="text-2xl font-bold">{pricing ? formatStorePaise(pricing.totalPaise) : '—'}</span>
            </div>
            <p className="mt-2 text-xs leading-5 text-[var(--muted)]">
              Digital delivery only—no shipping charge. The backend recalculates the final amount; displayed prices are estimates until server confirmation.
            </p>
          </div>

          <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-500">05 · Secure payment</p>
                <h2 className="mt-2 text-xl font-bold">Payment</h2>
              </div>
              <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-bold tracking-tight text-[var(--foreground)]">
                Razorpay
              </div>
            </div>
            <div
              className={`mt-5 flex items-start gap-3 rounded-2xl border p-4 text-sm ${
                availability.checking
                  ? 'border-[var(--border)] bg-[var(--surface)] text-[var(--muted)]'
                  : availability.enabled
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                    : 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200'
              }`}
              role="status"
              aria-live="polite"
            >
              {availability.enabled
                ? <CreditCard size={18} className="mt-0.5 shrink-0" aria-hidden="true" />
                : <AlertCircle size={18} className="mt-0.5 shrink-0" aria-hidden="true" />}
              <p>
                {availability.checking
                  ? 'Checking secure payment availability…'
                  : availability.enabled
                    ? 'Secure payment is available. You will complete payment in Razorpay Checkout.'
                    : 'Online payments are currently unavailable. You will not be charged.'}
              </p>
            </div>
            <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs leading-5">
              <p className="font-semibold">Payment methods</p>
              <p className="mt-1 text-[var(--muted)]">
                {availability.enabled
                  ? 'Razorpay will show only the methods enabled and available for this checkout.'
                  : 'Unavailable while online payments are disabled. No payment method is currently offered.'}
              </p>
            </div>
            <button
              type="submit"
              disabled={!canSubmit}
              className="mt-5 flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-4 text-sm font-bold text-white shadow-lg shadow-blue-600/15 transition hover:-translate-y-0.5 hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none disabled:hover:translate-y-0"
            >
              {availability.checking || isBusy
                ? 'Preparing secure checkout…'
                : availability.enabled
                  ? 'Continue to secure payment'
                  : 'Payments unavailable'}
              <ArrowRight size={18} />
            </button>
            <p className="mt-3 text-center text-xs text-[var(--muted)]">
              {availability.checking
                ? 'Checking payment availability with the backend.'
                : availability.enabled
                  ? consent.termsAccepted && consent.privacyAccepted && consent.cancellationRefundAccepted
                    ? 'Your payment details are handled by Razorpay, not stored by Tech in Air.'
                    : 'Accept all three policies above before continuing.'
                  : availability.reason || 'Payments are not enabled. You will not be charged.'}
            </p>
            {(checkoutStatus || errorMessage) && (
              <p
                id="checkout-feedback"
                role={errorMessage ? 'alert' : 'status'}
                aria-live={errorMessage ? 'assertive' : 'polite'}
                className={`mt-4 rounded-xl p-3 text-sm ${
                errorMessage
                  ? 'bg-red-500/10 text-red-600'
                  : 'bg-blue-500/10 text-blue-600 dark:text-blue-300'
                }`}
              >
                {errorMessage || checkoutStatus}
              </p>
            )}
            <div className="mt-5 flex items-start gap-3 border-t border-[var(--border)] pt-5 text-xs leading-5 text-[var(--muted)]">
              <Lock size={17} className="mt-0.5 shrink-0 text-blue-500" aria-hidden="true" />
              <p>Secure payment details are entered directly in Razorpay Checkout. Tech in Air does not store your card or banking credentials.</p>
            </div>
          </div>

          <Link to="/store/cart" className="inline-flex items-center gap-2 text-sm font-semibold text-blue-500">
            <ArrowLeft size={17} /> Back to Cart
          </Link>
        </aside>
      </form>
    </div>
  )
}
