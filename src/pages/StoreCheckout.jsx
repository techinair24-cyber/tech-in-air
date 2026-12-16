import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CreditCard,
  Lock,
  PackageCheck,
  ShoppingBag,
  FileText,
  Tag,
  X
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
  hashStoreCustomerDocument
} from '../lib/storeCustomerDocuments.mjs'
import { priceStoreCheckoutItems } from '../lib/storeCheckoutPricing.mjs'
import { createStoreCartEntry, getStoreEntryKey } from '../lib/storeCartEntries'
import { getStoreProductCover } from '../data/storeProductImages'
import {
  INVITATION_DIGITAL_NOTICE,
  INVITATION_LANGUAGES,
  INVITATION_STYLES
} from '../data/digitalInvitations'
import {
  getCheckoutAttemptTokens,
  invokeStoreFunction,
  loadRazorpayCheckoutScript,
  storeOrderAccessToken
} from '../lib/storeCheckoutApi'
import { useAuth } from '../context/AuthContext'
import { supabase } from '../lib/supabase'

const CUSTOMER_SERVICE_NAMES = {
  'career-fresher-resume': 'Professional & Fresher Resume Services',
  'career-linkedin-profile-services': 'LinkedIn Profile Services',
  'career-resume-review-update-services': 'Resume Review & Update Services'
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
    deliveryMethod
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

function selectionName(items, id) {
  return items.find((item) => item.id === id)?.name || null
}

function makeServiceRequirements(products) {
  const grouped = new Map()
  for (const product of products) {
    if (!Object.prototype.hasOwnProperty.call(CUSTOMER_SERVICE_NAMES, product.id)) continue
    const requirements = product.customerRequirements?.trim()
    if (!requirements) continue
    const entries = grouped.get(product.id) || []
    entries.push({
      packageName: product.selectedPackage?.name || 'Selected service',
      requirements
    })
    grouped.set(product.id, entries)
  }

  const result = Array.from(grouped, ([productId, entries]) => ({
    productId,
    requirements: entries.length === 1
      ? entries[0].requirements
      : entries.map((entry, index) =>
          `Cart item ${index + 1} (${entry.packageName}):\n${entry.requirements}`
        ).join('\n\n')
  }))
  return result
}

function makeSupportingDocuments(products, getFileRecord) {
  return products.flatMap((product) =>
    (product.customerDocuments || []).map((document) => {
      const fileRecord = getFileRecord(document.clientUploadId)
      return {
        ...document,
        id: document.clientUploadId,
        file: fileRecord?.file || null,
        status: fileRecord?.file ? 'selected' : 'missing_file',
        progress: 0,
        documentId: null
      }
    })
  )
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
  const isInvitation = product.categoryId === 'invitations'
  const invitationStyle = INVITATION_STYLES.find(
    (style) => style.id === entry.configuration?.designId
  )?.name

  return (
    <article className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <div className="grid aspect-[4/3] w-20 shrink-0 place-items-center overflow-hidden rounded-xl border border-[var(--border)] bg-[var(--card)] text-blue-500">
          {getStoreProductCover(product) && !imageFailed ? (
            <img
              src={getStoreProductCover(product)}
              alt=""
              className="h-full w-full object-contain object-center"
              loading="lazy"
              decoding="async"
              width={600}
              height={450}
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
        {product.careerServiceType === 'linkedin' &&
          entry.configuration?.linkedinServiceOption && (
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
        {isInvitation && (
          <>
            <div><dt className="inline font-semibold">Design: </dt><dd className="inline">{invitationStyle || 'To be confirmed'}</dd></div>
            <div><dt className="inline font-semibold">Event: </dt><dd className="inline">{entry.configuration?.eventTitle || '—'}</dd></div>
            <div><dt className="inline font-semibold">Host: </dt><dd className="inline">{entry.configuration?.hostName || '—'}</dd></div>
            <div><dt className="inline font-semibold">Event date: </dt><dd className="inline">{entry.configuration?.eventDate || '—'}</dd></div>
            <div className="sm:col-span-2">
              <dt className="inline font-semibold">Languages: </dt>
              <dd className="inline">
                {(entry.configuration?.languages || [])
                  .map((id) => INVITATION_LANGUAGES.find((language) => language.id === id)?.name || id)
                  .join(', ') || 'English'}
              </dd>
            </div>
            <div><dt className="inline font-semibold">Customer photos: </dt><dd className="inline">{entry.configuration?.photoUploadIds?.length || 0}</dd></div>
          </>
        )}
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
          {isInvitation && pricingItem?.pricingBreakdown?.lines?.length > 0 && (
            <ul className="mt-4 space-y-2 border-t border-[var(--border)] pt-4 text-xs">
              {pricingItem.pricingBreakdown.lines.map((line) => (
                <li key={line.label} className="flex justify-between gap-3">
                  <span className="text-[var(--muted)]">{line.label}</span>
                  <span className="shrink-0 font-medium">{formatStorePaise(line.amountPaise)}</span>
                </li>
              ))}
            </ul>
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
  const {
    cart,
    getCartProducts,
    removeFromCart,
    getCartDocumentFileRecord,
    updateCartCustomerData
  } = useStore()
  const restoredDraft = restoreCheckoutDraft(location.state)
  const [customer, setCustomer] = useState(() => restoredDraft?.customer || initialCustomer)
  const [deliveryMethod, setDeliveryMethod] = useState(() => restoredDraft?.deliveryMethod || 'email')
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
  const [couponCodeInput, setCouponCodeInput] = useState('')
  const [appliedCouponState, setAppliedCouponState] = useState(null)
  const [couponFeedback, setCouponFeedback] = useState({ message: '', error: false })
  const [couponLoading, setCouponLoading] = useState(false)
  const [documentOrderNumber, setDocumentOrderNumber] = useState('')
  const [uploadDecisionRequired, setUploadDecisionRequired] = useState(false)
  const checkoutInFlight = useRef(false)
  const paymentResponseReceived = useRef(false)
  const paymentOutcomeHint = useRef(null)
  const razorpayInstance = useRef(null)
  const excludedDocumentIds = useRef(new Set())
  const removedDocumentIds = useRef(new Set())

  const cartProducts = useMemo(
    () => getCartProducts(storeProducts),
    [cart, getCartProducts]
  )
  const singleEntryKey = location.state?.checkoutScope === 'single'
    ? location.state.checkoutEntryKey
    : null
  const checkoutProducts = useMemo(
    () => singleEntryKey
      ? cartProducts.filter((product) =>
          getStoreEntryKey(product.cartEntry) === singleEntryKey
        )
      : cartProducts,
    [cartProducts, singleEntryKey]
  )
  const hasMissingItems = singleEntryKey
    ? checkoutProducts.length !== 1
    : cart.length !== cartProducts.length
  const checkoutItems = useMemo(
    () => checkoutProducts.map(makeCheckoutItem),
    [checkoutProducts]
  )
  const checkoutItemsFingerprint = JSON.stringify(checkoutItems)
  const serviceRequirements = makeServiceRequirements(checkoutProducts)
  const [supportingDocuments, setSupportingDocuments] = useState(() =>
    makeSupportingDocuments(checkoutProducts, getCartDocumentFileRecord)
  )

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
  const currentCustomerEmail = customer.email.trim().toLowerCase()
  const appliedCoupon = appliedCouponState &&
    appliedCouponState.itemsFingerprint === checkoutItemsFingerprint &&
    appliedCouponState.customerEmail === currentCustomerEmail
      ? appliedCouponState.coupon
      : null
  const payablePaise = pricing
    ? Math.max(0, pricing.subtotalPaise - (appliedCoupon?.discountPaise || 0))
    : null
  const isZeroPayable = payablePaise === 0 && Boolean(appliedCoupon)
  const containsInvitations = checkoutProducts.some(
    (product) => product.categoryId === 'invitations'
  )

  useEffect(() => {
    if (
      appliedCouponState &&
      (appliedCouponState.itemsFingerprint !== checkoutItemsFingerprint ||
        appliedCouponState.customerEmail !== currentCustomerEmail)
    ) {
      setAppliedCouponState(null)
      setCouponFeedback({
        message: 'Your cart or checkout email changed. Apply the coupon again to refresh eligibility.',
        error: false
      })
    }
  }, [appliedCouponState, checkoutItemsFingerprint, currentCustomerEmail])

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

  async function applyCoupon(event) {
    event?.preventDefault()
    if (couponLoading || !pricing || !couponCodeInput.trim()) return
    if (!currentCustomerEmail) {
        setCouponFeedback({
          message: 'Enter your email address before applying a coupon.',
          error: true
        })
        return
    }

    setCouponLoading(true)
    setCouponFeedback({ message: '', error: false })
    try {
        const { data, error } = await invokeStoreFunction('store-validate-coupon', {
          body: {
            couponCode: couponCodeInput.trim(),
            email: currentCustomerEmail,
            items: checkoutItems
          }
        })
        if (error || !data) {
          throw new Error(data?.error || 'The coupon could not be checked. Try again.')
        }
        if (data.valid !== true || !data.coupon) {
          setAppliedCouponState(null)
          setCouponFeedback({
            message: data.message || 'That coupon cannot be applied to this order.',
            error: true
          })
          return
        }
        if (
          data.coupon.subtotalPaise !== pricing.subtotalPaise ||
          !Number.isSafeInteger(data.coupon.discountPaise) ||
          data.coupon.discountPaise < 0 ||
          data.coupon.discountPaise > pricing.subtotalPaise ||
          data.coupon.totalPaise !== pricing.subtotalPaise - data.coupon.discountPaise
        ) {
          throw new Error('The coupon total could not be verified. Apply it again.')
        }
        setAppliedCouponState({
          coupon: data.coupon,
          itemsFingerprint: checkoutItemsFingerprint,
          customerEmail: currentCustomerEmail
        })
        setCouponCodeInput(data.coupon.code)
        setCouponFeedback({
          message: `${data.coupon.code} applied successfully.`,
          error: false
        })
    } catch (error) {
        setAppliedCouponState(null)
        setCouponFeedback({
          message: error?.message || 'The coupon could not be checked. Try again.',
          error: true
        })
    } finally {
        setCouponLoading(false)
    }
  }

  function removeCoupon() {
    setAppliedCouponState(null)
    setCouponCodeInput('')
    setCouponFeedback({ message: 'Coupon removed.', error: false })
  }

  async function uploadSupportingDocuments(orderNumber, accessToken) {
    for (const document of supportingDocuments) {
      if (
        document.status === 'uploaded' ||
        excludedDocumentIds.current.has(document.id)
      ) continue
      try {
        if (!document.file) {
          throw new Error('The file is unavailable. Re-select it from your cart.')
        }
        const contentSha256 = await hashStoreCustomerDocument(document.file)
        if (
          document.contentSha256 &&
          document.contentSha256 !== contentSha256
        ) {
          throw new Error('The selected file no longer matches the saved document.')
        }
        const prepared = await invokeStoreFunction('store-customer-documents', {
          body: {
            action: 'prepare-upload',
            orderNumber,
            productId: document.productId,
            clientUploadId: document.id,
            fileName: document.fileName,
            contentType: document.contentType,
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
            mimeType: document.contentType,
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
        throw new Error(`${document.fileName}: ${message}`)
      }
    }
  }

  async function continueWithoutFailedDocuments() {
    if (isBusy) return
    const failedDocuments = supportingDocuments.filter((document) =>
      document.status !== 'uploaded' &&
      document.status !== 'removed' &&
      !excludedDocumentIds.current.has(document.id)
    )
    if (failedDocuments.some((document) => document.productId?.startsWith('invitation-'))) {
      setErrorMessage('Selected invitation photos are part of the confirmed price. Retry their secure upload or return to the cart; they cannot be removed after the order is created.')
      return
    }
    if (failedDocuments.length === 0 && removedDocumentIds.current.size === 0) {
      setUploadDecisionRequired(false)
      return
    }

    setIsBusy(true)
    setErrorMessage('')
    try {
      const tokens = await getCheckoutAttemptTokens(
        checkoutItems,
        appliedCoupon?.code || ''
      )
      for (const document of failedDocuments) {
        if (!document.documentId || !documentOrderNumber) continue
        const { data, error } = await invokeStoreFunction('store-customer-documents', {
          body: {
            action: 'remove',
            orderNumber: documentOrderNumber,
            documentId: document.documentId
          },
          headers: { 'X-Store-Order-Token': tokens.accessToken }
        })
        if (error || data?.ok !== true) {
          throw new Error(
            data?.error ||
            error?.message ||
            `The failed document ${document.fileName} could not be cleaned up. Retry or try again later.`
          )
        }
        setSupportingDocuments((previous) => previous.map((item) =>
          item.id === document.id ? { ...item, status: 'removed' } : item
        ))
        excludedDocumentIds.current.add(document.id)
        removedDocumentIds.current.add(document.id)
      }

      const failedIds = new Set([
        ...failedDocuments.map((document) => document.id),
        ...removedDocumentIds.current
      ])
      for (const product of checkoutProducts) {
        const remainingDocuments = (product.customerDocuments || [])
          .filter((document) => !failedIds.has(document.clientUploadId))
        const result = updateCartCustomerData(
          product.cartEntry,
          product.id,
          { customerDocuments: remainingDocuments }
        )
        if (!result.success) throw new Error(result.message)
      }
      failedIds.forEach((id) => excludedDocumentIds.current.add(id))
      setSupportingDocuments((previous) =>
        previous.filter((document) => !failedIds.has(document.id))
      )
      setUploadDecisionRequired(false)
      setCheckoutStatus('Proceeding without the failed optional documents…')
      setIsBusy(false)
      checkoutInFlight.current = false
      await handleSubmit()
    } catch (error) {
      setErrorMessage(error?.message || 'Failed documents could not be removed safely.')
      setIsBusy(false)
      checkoutInFlight.current = false
    }
  }

  function navigateToOrderStatus(orderNumber, accessToken, outcomeHint = null) {
    storeOrderAccessToken(orderNumber, accessToken)
    navigate(`/store/order/${encodeURIComponent(orderNumber)}`, {
      state: {
        checkoutDraft: {
          customer,
          deliveryMethod
        },
        outcomeHint
      }
    })
  }

  async function handleSubmit(event) {
    event?.preventDefault()
    if (
      !consent.termsAccepted ||
      !consent.privacyAccepted ||
      !consent.cancellationRefundAccepted
    ) {
      setErrorMessage('Please accept all three policies before continuing.')
      return
    }
    if (
      checkoutInFlight.current ||
      !pricing ||
      (!availability.enabled && !isZeroPayable)
    ) return
    checkoutInFlight.current = true
    paymentResponseReceived.current = false
    paymentOutcomeHint.current = null
    setIsBusy(true)
    setErrorMessage('')
    setCheckoutStatus('Preparing your secure order…')

    try {
      if (serviceRequirements.some((entry) => entry.requirements.length > 5000)) {
        throw new Error('Combined requirements for the same service must be 5000 characters or fewer.')
      }
      const requestBody = {
        customer: {
          ...customer,
          whatsapp: customer.useSamePhoneForWhatsApp ? customer.phone : customer.whatsapp
        },
        deliveryMethod,
        serviceRequirements,
        consent,
        items: checkoutItems,
        ...(appliedCoupon ? { couponCode: appliedCoupon.code } : {})
      }
      const documentIds = supportingDocuments
        .filter((document) => !excludedDocumentIds.current.has(document.id))
        .map((document) => document.id)
      if (documentIds.length > 5 || new Set(documentIds).size !== documentIds.length) {
        throw new Error('The order contains invalid or duplicate supporting documents. Review your cart.')
      }
      const documentHashes = supportingDocuments
        .filter((document) => !excludedDocumentIds.current.has(document.id))
        .map((document) => document.contentSha256)
        .filter(Boolean)
      if (new Set(documentHashes).size !== documentHashes.length) {
        throw new Error('The same document is selected more than once. Review your cart.')
      }
      const tokens = await getCheckoutAttemptTokens(
        checkoutItems,
        appliedCoupon?.code || ''
      )
      const { data: orderData, error: orderError } = await invokeStoreFunction('store-create-order', {
        body: { ...requestBody, deferPayment: true },
        headers: {
          'Idempotency-Key': tokens.idempotencyKey,
          'X-Store-Order-Token': tokens.accessToken
        }
      })
      if (orderError || !orderData) {
        throw new Error(orderData?.error || 'A secure order could not be created.')
      }
      if (typeof orderData.orderNumber !== 'string') {
        throw new Error('The secure order reference was invalid.')
      }
      if (orderData.orderNumber) {
        setDocumentOrderNumber(orderData.orderNumber)
        storeOrderAccessToken(orderData.orderNumber, tokens.accessToken)
      }
      if (orderData.alreadyPaid || orderData.paymentStatus === 'paid') {
        navigateToOrderStatus(orderData.orderNumber, tokens.accessToken)
        return
      }
      if (orderData.alreadyConfirmed || orderData.paymentStatus === 'free') {
        navigateToOrderStatus(orderData.orderNumber, tokens.accessToken)
        return
      }
      if (orderData.paymentStatus === 'verification_pending') {
        setCheckoutStatus(orderData.message || 'Order status is being reconciled.')
        navigateToOrderStatus(orderData.orderNumber, tokens.accessToken, 'pending')
        return
      }

      const missingFiles = supportingDocuments.filter((document) =>
        !excludedDocumentIds.current.has(document.id) &&
        document.status !== 'uploaded' &&
        !document.file
      )
      if (missingFiles.length > 0) {
        setSupportingDocuments((previous) => previous.map((document) =>
          missingFiles.some((missing) => missing.id === document.id)
            ? { ...document, status: 'missing_file' }
            : document
        ))
        setUploadDecisionRequired(true)
        setCheckoutStatus('Some selected files were not restored after refresh. Re-select them from your cart, or choose to continue without them.')
        setIsBusy(false)
        checkoutInFlight.current = false
        return
      }

      try {
        setCheckoutStatus('Uploading your supporting documents securely…')
        await uploadSupportingDocuments(orderData.orderNumber, tokens.accessToken)
      } catch (error) {
        setUploadDecisionRequired(true)
        setCheckoutStatus('An optional document could not be uploaded. Choose whether to retry or continue without failed documents.')
        setErrorMessage(error?.message || 'Document upload failed. Choose retry or continue without failed documents.')
        setIsBusy(false)
        checkoutInFlight.current = false
        return
      }

      setCheckoutStatus(
        isZeroPayable
          ? 'Confirming your discounted order…'
          : 'Preparing secure payment…'
      )
      const { data, error } = await invokeStoreFunction('store-create-order', {
        body: { ...requestBody, deferPayment: false },
        headers: {
          'Idempotency-Key': tokens.idempotencyKey,
          'X-Store-Order-Token': tokens.accessToken
        }
      })
      if (error || !data) {
        throw new Error(data?.error || 'A secure payment order could not be created.')
      }
      if (data.paymentStatus === 'free' || data.orderConfirmed === true) {
        navigateToOrderStatus(data.orderNumber, tokens.accessToken)
        return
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
        data.amountPaise !== payablePaise ||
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

  const canSubmit = (availability.enabled || isZeroPayable) &&
    consent.termsAccepted &&
    consent.privacyAccepted &&
    consent.cancellationRefundAccepted &&
    Boolean(pricing) &&
    !hasMissingItems &&
    !uploadDecisionRequired &&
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
            {containsInvitations && (
              <p className="mt-3 max-w-2xl rounded-xl border border-blue-500/25 bg-blue-500/[0.06] p-3 text-xs leading-5 text-[var(--muted)]">
                {INVITATION_DIGITAL_NOTICE}
              </p>
            )}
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
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-500">02 · Before you continue</p>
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
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-500">03 · Your selection</p>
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

            <section className="mt-5 rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <h3 className="text-sm font-semibold">Coupon code</h3>
              {appliedCoupon ? (
                <div className="mt-3 flex items-start justify-between gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
                  <div className="flex min-w-0 items-start gap-2">
                    <Tag size={17} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" />
                    <div className="min-w-0">
                      <p className="break-all text-sm font-bold">{appliedCoupon.code}</p>
                      <p className="mt-1 text-xs text-[var(--muted)]">
                        {appliedCoupon.discountType === 'percentage'
                          ? `${(appliedCoupon.discountValue / 100).toFixed(
                              appliedCoupon.discountValue % 100 === 0 ? 0 : 2
                            )}% OFF`
                          : `${formatStorePaise(appliedCoupon.discountValue)} OFF`}
                        {' · '}
                        {appliedCoupon.name}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={removeCoupon}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[var(--border)] px-2.5 py-1.5 text-xs font-semibold"
                  >
                    <X size={14} aria-hidden="true" />
                    Remove
                  </button>
                </div>
              ) : (
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <input
                    aria-label="Coupon code"
                    autoComplete="off"
                    maxLength={32}
                    value={couponCodeInput}
                    onChange={(event) => {
                      setCouponCodeInput(event.target.value)
                      setCouponFeedback({ message: '', error: false })
                    }}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') {
                        event.preventDefault()
                        applyCoupon()
                      }
                    }}
                    placeholder="Enter coupon code"
                    className="min-w-0 flex-1 rounded-xl border border-[var(--border)] bg-[var(--card)] px-3 py-2.5 text-sm uppercase outline-none focus:border-blue-500"
                  />
                  <button
                    type="button"
                    onClick={applyCoupon}
                    disabled={couponLoading || !pricing || !couponCodeInput.trim()}
                    className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {couponLoading ? 'Checking…' : 'Apply'}
                  </button>
                </div>
              )}
              {couponFeedback.message && (
                <p
                  className={`mt-3 text-xs ${
                    couponFeedback.error
                      ? 'text-red-600 dark:text-red-300'
                      : 'text-emerald-700 dark:text-emerald-300'
                  }`}
                  role={couponFeedback.error ? 'alert' : 'status'}
                  aria-live={couponFeedback.error ? 'assertive' : 'polite'}
                >
                  {couponFeedback.message}
                </p>
              )}
            </section>

            <div className="my-6 border-t border-[var(--border)]" />
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-4">
                <dt className="text-[var(--muted)]">Original subtotal</dt>
                <dd className="font-semibold">{pricing ? formatStorePaise(pricing.subtotalPaise) : '—'}</dd>
              </div>
              {appliedCoupon && (
                <div className="flex justify-between gap-4">
                  <dt className="text-[var(--muted)]">Coupon {appliedCoupon.code}</dt>
                  <dd className="font-semibold">
                    {appliedCoupon.discountType === 'percentage'
                      ? `${(appliedCoupon.discountValue / 100).toFixed(
                          appliedCoupon.discountValue % 100 === 0 ? 0 : 2
                        )}% OFF`
                      : `${formatStorePaise(appliedCoupon.discountValue)} OFF`}
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-4">
                <dt className="text-[var(--muted)]">Discount</dt>
                <dd className="font-semibold">
                  {pricing
                    ? (appliedCoupon?.discountPaise || pricing.discountPaise) > 0
                      ? `−${formatStorePaise(appliedCoupon?.discountPaise || pricing.discountPaise)}`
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
              <span className="text-2xl font-bold">{pricing ? formatStorePaise(payablePaise) : '—'}</span>
            </div>
            <p className="mt-2 text-xs leading-5 text-[var(--muted)]">
              Digital delivery only—no shipping charge. Coupon eligibility and the final amount are recalculated by the secure backend.
            </p>
          </div>

          <div className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-7">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-500">
                  {isZeroPayable ? '04 · Order confirmation' : '04 · Secure payment'}
                </p>
                <h2 className="mt-2 text-xl font-bold">
                  {isZeroPayable ? 'Place your order' : 'Payment'}
                </h2>
              </div>
              {!isZeroPayable && (
                <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm font-bold tracking-tight text-[var(--foreground)]">
                  Razorpay
                </div>
              )}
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
                    ? isZeroPayable
                      ? 'Your coupon covers the full order. No payment is due; place the order to confirm it.'
                      : 'Secure payment is available. You will complete payment in Razorpay Checkout.'
                    : isZeroPayable
                      ? 'Your coupon covers the full order. Your order can be confirmed without Razorpay.'
                      : 'Online payments are currently unavailable. You will not be charged.'}
              </p>
            </div>
            {!isZeroPayable && (
              <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs leading-5">
              <p className="font-semibold">Payment methods</p>
              <p className="mt-1 text-[var(--muted)]">
                {availability.enabled
                  ? 'Razorpay will show only the methods enabled and available for this checkout.'
                  : 'Unavailable while online payments are disabled. No payment method is currently offered.'}
              </p>
            </div>
            )}
            {supportingDocuments.length > 0 && (
              <div className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
                <p className="text-sm font-semibold">Supporting document upload status</p>
                <ul className="mt-3 space-y-3">
                  {supportingDocuments.map((document) => (
                    <li key={document.id} className="flex items-start gap-2 text-xs">
                      <FileText size={16} className="mt-0.5 shrink-0 text-blue-500" aria-hidden="true" />
                      <div className="min-w-0 flex-1">
                        <p className="break-all font-medium">{document.fileName}</p>
                        <p className="mt-1 text-[var(--muted)]">
                          {formatStoreCustomerDocumentSize(document.fileSizeBytes)}
                          {' · '}
                          {CUSTOMER_SERVICE_NAMES[document.productId] || 'Service document'}
                          {' · '}
                          {document.status === 'uploaded'
                            ? 'Uploaded securely'
                            : document.status === 'uploading'
                              ? `Uploading ${document.progress}%`
                              : document.status === 'missing_file'
                                ? 'Re-selection required'
                                : document.status === 'error'
                                  ? 'Upload failed'
                                  : document.status === 'removed'
                                    ? 'Removed'
                                    : 'Ready to upload'}
                        </p>
                        {document.status === 'uploading' && (
                          <progress
                            className="mt-2 h-2 w-full accent-blue-600"
                            max="100"
                            value={document.progress}
                            aria-label={`Uploading ${document.fileName}`}
                          />
                        )}
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {uploadDecisionRequired && (
              <div className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4">
                <p className="text-sm font-semibold text-amber-800 dark:text-amber-200">
                  Choose how to continue
                </p>
                <p className="mt-1 text-xs leading-5 text-amber-800 dark:text-amber-200">
                  Payment will not start until selected files are securely uploaded.
                </p>
                {supportingDocuments.some((document) =>
                  document.productId?.startsWith('invitation-') &&
                  document.status !== 'uploaded' &&
                  document.status !== 'removed' &&
                  !excludedDocumentIds.current.has(document.id)
                ) && (
                  <p className="mt-2 text-xs leading-5 text-amber-900 dark:text-amber-100">
                    Selected invitation photos are part of the confirmed price and cannot be skipped after order creation.
                  </p>
                )}
                <div className="mt-3 flex flex-wrap gap-2">
                  {supportingDocuments.some((document) =>
                    document.status !== 'uploaded' &&
                    document.status !== 'removed' &&
                    document.file &&
                    !excludedDocumentIds.current.has(document.id)
                  ) && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleSubmit()}
                      className="rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white disabled:opacity-50"
                    >
                      Retry failed uploads
                    </button>
                  )}
                  {supportingDocuments.some((document) =>
                    document.status === 'missing_file'
                  ) && (
                    <Link
                      to="/store/cart"
                      className="rounded-lg border border-[var(--border)] px-3 py-2 text-xs font-semibold"
                    >
                      Return to Cart to re-select files
                    </Link>
                  )}
                  {!supportingDocuments.some((document) =>
                    document.productId?.startsWith('invitation-') &&
                    document.status !== 'uploaded' &&
                    document.status !== 'removed' &&
                    !excludedDocumentIds.current.has(document.id)
                  ) && (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={continueWithoutFailedDocuments}
                      className="rounded-lg border border-amber-700/40 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-200 disabled:opacity-50"
                    >
                      Continue without failed documents
                    </button>
                  )}
                </div>
              </div>
            )}
            <button
              type="submit"
              disabled={!canSubmit}
              className="mt-5 flex min-h-14 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-4 text-sm font-bold text-white shadow-lg shadow-blue-600/15 transition hover:-translate-y-0.5 hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none disabled:hover:translate-y-0"
            >
              {availability.checking || isBusy
                ? (isZeroPayable ? 'Confirming your order…' : 'Preparing secure checkout…')
                : isZeroPayable
                  ? 'Place Order'
                  : availability.enabled
                    ? 'Continue to secure payment'
                    : 'Payments unavailable'}
              <ArrowRight size={18} />
            </button>
            <p className="mt-3 text-center text-xs text-[var(--muted)]">
              {availability.checking
                ? isZeroPayable
                  ? 'No payment is required for this fully discounted order.'
                  : 'Checking payment availability with the backend.'
                : availability.enabled
                  ? consent.termsAccepted && consent.privacyAccepted && consent.cancellationRefundAccepted
                    ? 'Your payment details are handled by Razorpay, not stored by Tech in Air.'
                    : 'Accept all three policies above before continuing.'
                  : isZeroPayable
                    ? 'Your order will be confirmed without creating a payment transaction.'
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
              <p>
                {isZeroPayable
                  ? 'No Razorpay payment or payment transaction will be created for this fully discounted order.'
                  : 'Secure payment details are entered directly in Razorpay Checkout. Tech in Air does not store your card or banking credentials.'}
              </p>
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
