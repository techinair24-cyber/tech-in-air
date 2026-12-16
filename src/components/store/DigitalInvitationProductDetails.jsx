import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  ImagePlus,
  Maximize2,
  ShoppingCart,
  Trash2
} from 'lucide-react'

import ApprovedReviews from '../ApprovedReviews'
import StoreProductCard from '../StoreProductCard'
import { useStore } from '../../context/StoreContext'
import { getStoreProducts } from '../../data/storeProducts'
import { getStoreProductCover } from '../../data/storeProductImages'
import {
  getInvitationPriceBreakdown,
  getInvitationStyles,
  INVITATION_DIGITAL_NOTICE,
  INVITATION_LANGUAGES
} from '../../data/digitalInvitations'
import { createInvitationPreviewDataUrl } from '../../lib/invitationArtwork'
import {
  createStoreCartEntry,
  getStoreEntryKey
} from '../../lib/storeCartEntries'
import {
  formatStoreCustomerDocumentSize,
  getStoreCustomerDocumentError,
  getStoreCustomerDocumentMimeType,
  hashStoreCustomerDocument
} from '../../lib/storeCustomerDocuments.mjs'
import { formatStorePaise } from '../../lib/storePricing'

const commonFields = [
  { id: 'eventTitle', label: 'Event title', required: true, maxLength: 100 },
  { id: 'hostName', label: 'Host or organizer name', required: true, maxLength: 160 },
  { id: 'eventDate', label: 'Event date', type: 'date', required: true, maxLength: 10 },
  { id: 'eventTime', label: 'Event time', maxLength: 80 },
  { id: 'venueName', label: 'Venue name', required: true, maxLength: 160 },
  { id: 'venueAddress', label: 'Complete venue address', maxLength: 500, multiline: true },
  { id: 'mapsLink', label: 'Google Maps location link', type: 'url', maxLength: 500 },
  { id: 'rsvpName', label: 'RSVP name', maxLength: 120 },
  { id: 'rsvpContact', label: 'RSVP contact number', type: 'tel', maxLength: 40 },
  { id: 'invitationMessage', label: 'Invitation message', maxLength: 1000, multiline: true }
]

const additionalFields = {
  wedding: [
    { id: 'brideName', label: "Bride's name", required: true, maxLength: 100 },
    { id: 'groomName', label: "Groom's name", required: true, maxLength: 100 },
    { id: 'brideFamily', label: "Bride's family details", maxLength: 300, multiline: true },
    { id: 'groomFamily', label: "Groom's family details", maxLength: 300, multiline: true },
    { id: 'ceremonyDetails', label: 'Ceremony details', maxLength: 500, multiline: true },
    { id: 'receptionDetails', label: 'Reception details', maxLength: 500, multiline: true }
  ],
  birthday: [
    { id: 'birthdayPerson', label: "Birthday person's name", required: true, maxLength: 100 },
    { id: 'birthdayAge', label: 'Age (optional)', maxLength: 3 },
    { id: 'birthdayTheme', label: 'Birthday theme', maxLength: 200 }
  ],
  business: [
    { id: 'businessName', label: 'Business name', required: true, maxLength: 160 },
    { id: 'eventName', label: 'Event name', required: true, maxLength: 160 },
    { id: 'organizerName', label: 'Organizer name', maxLength: 160 },
    { id: 'chiefGuest', label: 'Chief guest (optional)', maxLength: 160 },
    { id: 'eventSchedule', label: 'Event schedule', maxLength: 700, multiline: true }
  ],
  religious: [
    { id: 'ceremonyName', label: 'Ceremony name', required: true, maxLength: 160 },
    { id: 'personOrFamilyName', label: 'Person or family name', required: true, maxLength: 160 },
    { id: 'religiousVenue', label: 'Religious venue', maxLength: 200 },
    { id: 'ceremonyDetails', label: 'Ceremony details', maxLength: 500, multiline: true }
  ],
  family: [
    { id: 'ceremonyName', label: 'Ceremony name (if applicable)', maxLength: 160 },
    { id: 'personOrFamilyName', label: 'Person or family name', maxLength: 160 },
    { id: 'ceremonyDetails', label: 'Ceremony details', maxLength: 500, multiline: true }
  ],
  education: [
    { id: 'organizerName', label: 'Organizer name', maxLength: 160 },
    { id: 'chiefGuest', label: 'Chief guest (optional)', maxLength: 160 },
    { id: 'eventSchedule', label: 'Event schedule', maxLength: 700, multiline: true }
  ],
  party: [
    { id: 'birthdayTheme', label: 'Party theme', maxLength: 200 }
  ],
  general: [
    { id: 'personOrFamilyName', label: 'Person or family name', maxLength: 160 },
    { id: 'customRequirements', label: 'Additional design instructions', maxLength: 1000, multiline: true }
  ]
}

const defaultConfiguration = {
  colorTheme: 'White and gold',
  customTheme: '',
  eventTitle: '',
  hostName: '',
  eventDate: '',
  eventTime: '',
  venueName: '',
  venueAddress: '',
  mapsLink: '',
  rsvpName: '',
  rsvpContact: '',
  invitationMessage: '',
  exactWording: '',
  otherLanguage: ''
}

function getOriginalCartEntry(searchParams, productSlug, cart) {
  if (searchParams.get('edit') !== '1') return null
  const cartItemId = searchParams.get('cartItemId')
  return cart.find((entry) =>
    entry.cartItemId === cartItemId && entry.productSlug === productSlug
  ) || null
}

function getRequiredFields(product) {
  return [
    ...commonFields.filter((field) => field.required),
    ...(additionalFields[product.formType] || []).filter((field) => field.required)
  ]
}

function InvitationField({ field, value, onChange }) {
  const commonProps = {
    id: `invitation-${field.id}`,
    name: field.id,
    required: Boolean(field.required),
    maxLength: field.maxLength,
    value: value || '',
    onChange: (event) => onChange(field.id, event.target.value),
    className: 'mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm text-[var(--foreground)] outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15'
  }
  return (
    <label htmlFor={commonProps.id} className="block text-sm font-medium">
      {field.label}
      {field.required && <span className="ml-1 text-rose-600" aria-hidden="true">*</span>}
      {field.multiline ? (
        <textarea {...commonProps} rows={3} />
      ) : (
        <input {...commonProps} type={field.type || 'text'} />
      )}
    </label>
  )
}

function formatPriceLine(label, amountPaise) {
  return (
    <div key={label} className="flex items-center justify-between gap-4 text-sm">
      <span className="text-[var(--muted)]">{label}</span>
      <span className="font-medium">{formatStorePaise(amountPaise)}</span>
    </div>
  )
}

export default function DigitalInvitationProductDetails({ product }) {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const {
    cart,
    addToCart,
    updateCartEntry,
    getCartDocumentFileRecord,
    getCartProducts,
    toggleWishlist,
    isInWishlist
  } = useStore()
  const originalEntry = getOriginalCartEntry(searchParams, product.slug, cart)
  const originalConfiguration = originalEntry?.configuration || {}
  const [fields, setFields] = useState(() => ({
    ...defaultConfiguration,
    ...originalConfiguration
  }))
  const [selectedStyle, setSelectedStyle] = useState(() =>
    originalConfiguration.designId || product.styleIds[0]
  )
  const [languages, setLanguages] = useState(() =>
    Array.isArray(originalConfiguration.languages) && originalConfiguration.languages.length
      ? [...originalConfiguration.languages]
      : ['english']
  )
  const [customerDocuments, setCustomerDocuments] = useState(() =>
    (originalEntry?.customerDocuments || []).filter((document) => document.productId === product.id)
  )
  const [documentFiles, setDocumentFiles] = useState(() => new Map(
    (originalEntry?.customerDocuments || [])
      .map((document) => [
        document.clientUploadId,
        getCartDocumentFileRecord(document.clientUploadId)
      ])
      .filter(([, record]) => record)
  ))
  const [selectedSample, setSelectedSample] = useState(null)
  const [visibleDesignCount, setVisibleDesignCount] = useState(8)
  const [designStyleFilter, setDesignStyleFilter] = useState('all')
  const [previewZoom, setPreviewZoom] = useState(1)
  const [selectedDesign, setSelectedDesign] = useState(() => {
    const savedDesignId = originalConfiguration.selectedDesignId
    return product.images.find((image) => image.id === savedDesignId) || product.images[0] || null
  })
  const [photoError, setPhotoError] = useState('')
  const [isCheckingPhotos, setIsCheckingPhotos] = useState(false)
  const [feedback, setFeedback] = useState(null)
  const [photoUrls, setPhotoUrls] = useState({})
  const otherDocuments = cart
    .filter((entry) => getStoreEntryKey(entry) !== (originalEntry ? getStoreEntryKey(originalEntry) : null))
    .flatMap((entry) => entry.customerDocuments || [])
  const availableSlots = Math.max(0, 5 - otherDocuments.length - customerDocuments.length)
  const packageOption = product.packages[0]
  const styles = getInvitationStyles(product)
  const formFields = [
    ...commonFields,
    ...(additionalFields[product.formType] || [])
  ]
  const configuration = {
    ...fields,
    designId: selectedStyle,
    selectedDesignId: selectedDesign?.id || '',
    selectedDesignName: selectedDesign?.label || '',
    selectedDesignPreview: selectedDesign?.src || '',
    selectedDesignVideo: selectedDesign?.videoSrc || '',
    languages: [...new Set(languages)],
    photoUploadIds: customerDocuments.map((document) => document.clientUploadId)
  }
  const price = getInvitationPriceBreakdown(product, configuration)
  const requiredFields = getRequiredFields(product)
  const detailsComplete = requiredFields.every((field) =>
    typeof fields[field.id] === 'string' && fields[field.id].trim().length >= 2
  ) &&
    /^\d{4}-\d{2}-\d{2}$/.test(fields.eventDate || '') &&
    languages.length > 0 &&
    (!languages.includes('other') || fields.otherLanguage?.trim().length >= 2)
  const priceApproved = product.priceApproval === 'approved'
  const canPurchase = detailsComplete && priceApproved && Number.isSafeInteger(price.totalPaise)
  const currentConfiguration = { configuration }
  const inCart = Boolean(packageOption && cart.some((entry) =>
    entry.productSlug === product.slug &&
    entry.packageId === packageOption.id &&
    getStoreEntryKey(entry) === getStoreEntryKey({
      productSlug: product.slug,
      packageId: packageOption.id,
      countryCode: null,
      configuration
    })
  ))
  const inWishlist = isInWishlist(product.slug, packageOption?.id, null, currentConfiguration)
  const relatedProducts = getStoreProducts({
    category: 'invitations'
  }).filter((item) => item.slug !== product.slug).slice(0, 3)
  const activePreview = selectedDesign || selectedSample || product.images[0]
  const approximatePreview = useMemo(() => createInvitationPreviewDataUrl(
    product,
    activePreview?.id || 'classic',
    configuration
  ), [product, activePreview?.id, configuration.eventTitle, configuration.hostName, configuration.eventDate, configuration.eventTime, configuration.venueName])

  useEffect(() => {
    const nextUrls = {}
    for (const document of customerDocuments) {
      const file = documentFiles.get(document.clientUploadId)?.file
      if (file) nextUrls[document.clientUploadId] = URL.createObjectURL(file)
    }
    setPhotoUrls(nextUrls)
    return () => Object.values(nextUrls).forEach((url) => URL.revokeObjectURL(url))
  }, [customerDocuments, documentFiles])

  useEffect(() => {
    if (!selectedSample) return
    function closeOnEscape(event) {
      if (event.key === 'Escape') setSelectedSample(null)
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        const index = product.images.findIndex((image) => image.id === selectedSample.id)
        if (index >= 0) {
          const delta = event.key === 'ArrowLeft' ? -1 : 1
          const nextIndex = (index + delta + product.images.length) % product.images.length
          setSelectedSample(product.images[nextIndex])
        }
      }
    }
    document.addEventListener('keydown', closeOnEscape)
    return () => document.removeEventListener('keydown', closeOnEscape)
  }, [selectedSample, product.images])

  function updateField(key, value) {
    setFields((previous) => ({ ...previous, [key]: value }))
  }

  function toggleLanguage(languageId) {
    setLanguages((previous) => {
      const next = previous.includes(languageId)
        ? previous.filter((id) => id !== languageId)
        : [...previous, languageId]
      return [...new Set(next)]
    })
  }

  async function handlePhotoSelection(event) {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    if (!files.length) return

    setIsCheckingPhotos(true)
    const nextDocuments = [...customerDocuments]
    const nextFiles = new Map(documentFiles)
    const errors = []

    for (const file of files) {
      const mimeType = getStoreCustomerDocumentMimeType(file.name)
      if (!mimeType || !['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) {
        errors.push(`${file.name}: Choose a JPEG, PNG or WebP photo.`)
        continue
      }
      const validationError = getStoreCustomerDocumentError(
        file,
        otherDocuments.length + nextDocuments.length
      )
      if (validationError) {
        errors.push(`${file.name}: ${validationError}`)
        continue
      }

      let contentSha256
      try {
        contentSha256 = await hashStoreCustomerDocument(file)
      } catch {
        errors.push(`${file.name}: The photo could not be checked. Try selecting it again.`)
        continue
      }

      const existing = nextDocuments.find((document) =>
        document.contentSha256 === contentSha256
      )
      if (existing) {
        const canRestore = !nextFiles.has(existing.clientUploadId) &&
          existing.fileName === file.name &&
          existing.fileSizeBytes === file.size &&
          existing.contentType === mimeType
        if (canRestore) {
          nextFiles.set(existing.clientUploadId, { file, contentSha256 })
        } else {
          errors.push(`${file.name}: This photo is already selected.`)
        }
        continue
      }
      if (otherDocuments.some((document) => document.contentSha256 === contentSha256)) {
        errors.push(`${file.name}: This same photo is already selected in your cart.`)
        continue
      }
      if (otherDocuments.length + nextDocuments.length >= 5) {
        errors.push(`${file.name}: You can select up to five photos across the order.`)
        continue
      }

      const document = {
        clientUploadId: crypto.randomUUID(),
        productId: product.id,
        fileName: file.name,
        fileSizeBytes: file.size,
        contentType: mimeType,
        contentSha256
      }
      nextDocuments.push(document)
      nextFiles.set(document.clientUploadId, { file, contentSha256 })
    }

    setCustomerDocuments(nextDocuments)
    setDocumentFiles(nextFiles)
    setPhotoError(errors.join(' '))
    setIsCheckingPhotos(false)
  }

  function removePhoto(uploadId) {
    const nextFiles = new Map(documentFiles)
    nextFiles.delete(uploadId)
    setDocumentFiles(nextFiles)
    setCustomerDocuments((previous) =>
      previous.filter((document) => document.clientUploadId !== uploadId)
    )
    setPhotoError('')
  }

  function makeCustomerData() {
    return {
      customerRequirements: fields.customRequirements || '',
      customerDocuments,
      filesById: documentFiles
    }
  }

  function makeCartEntry() {
    return createStoreCartEntry(
      product,
      packageOption?.id,
      null,
      currentConfiguration,
      'invitation-base'
    )
  }

  function saveConfiguredInvitation(buyNow = false) {
    if (!canPurchase) {
      setFeedback({
        success: false,
        message: !priceApproved
          ? 'This proposed price needs approval before checkout can be enabled.'
          : 'Complete the required event details, design and language selections first.'
      })
      return
    }
    const result = originalEntry
      ? updateCartEntry(originalEntry, product, packageOption.id, null, currentConfiguration, makeCustomerData())
      : addToCart(product, packageOption.id, null, currentConfiguration, makeCustomerData())
    setFeedback(result)
    if (!result.success) return
    if (!buyNow) {
      navigate('/store/cart')
      return
    }
    const cartEntry = makeCartEntry()
    navigate('/store/checkout', {
      state: {
        checkoutScope: 'single',
        checkoutEntryKey: getStoreEntryKey(cartEntry)
      }
    })
  }

  function saveToWishlist() {
    const result = toggleWishlist(product, packageOption?.id, null, currentConfiguration)
    setFeedback(result)
  }

  return (
    <div className="mx-auto max-w-7xl px-4 pb-20 pt-6 sm:px-6 lg:px-8">
      <nav aria-label="Breadcrumb" className="mb-7 flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
        <Link to="/store" className="hover:text-blue-500">Store</Link>
        <span aria-hidden="true">/</span>
        <Link to="/store" state={{ category: 'invitations' }} className="hover:text-blue-500">Digital Invitation Cards</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page" className="text-[var(--foreground)]">{product.name}</span>
      </nav>

      <section className="grid gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(360px,0.95fr)]">
        <div>
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-500">Digital Invitation Cards</p>
              <h1 className="mt-2 text-3xl font-bold tracking-tight sm:text-4xl">{product.name}</h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)]">{product.shortDescription}</p>
            </div>
            <button type="button" onClick={saveToWishlist} aria-pressed={inWishlist} className="shrink-0 rounded-xl border border-[var(--border)] px-3 py-2 text-xs font-semibold hover:border-blue-500/50">
              {inWishlist ? 'Saved' : 'Save'}
            </button>
          </div>

          <div className="mt-5 overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
            <img
              src={getStoreProductCover(product)}
              alt={`${product.name} promotional cover`}
              loading="lazy"
              decoding="async"
              width={1200}
              height={900}
              className="aspect-[4/3] w-full object-contain object-center"
            />
          </div>

          <div className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-4 text-sm leading-6">
            <strong>Digital Product Only.</strong>{' '}
            {INVITATION_DIGITAL_NOTICE.replace(/^Digital Product Only\.\s*/, '')}
            {' '}Artwork is a sample preview; your final invitation is personalized after fulfillment.
          </div>

          {!priceApproved && (
            <p className="mt-4 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm leading-6 text-amber-900 dark:text-amber-100" role="status">
              This listed price is proposed and is not enabled for checkout until approved.
            </p>
          )}

          <section id="designs" className="mt-7 scroll-mt-24">
            <div className="mb-3 flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Premium design gallery</h2>
              <span className="text-xs text-[var(--muted)]">
                Preview only · {product.invitationFormat === 'animated' ? '10 playable videos' : '10 original layouts'}
              </span>
            </div>
            <div className="mb-4 flex flex-wrap gap-2">
              <button type="button" onClick={() => setDesignStyleFilter('all')} aria-pressed={designStyleFilter === 'all'} className={`rounded-full border px-3 py-2 text-xs font-semibold ${designStyleFilter === 'all' ? 'border-blue-500 bg-blue-500/10 text-blue-500' : 'border-[var(--border)]'}`}>All styles</button>
              {product.images.map((image) => (
                <button key={`filter-${image.id}`} type="button" onClick={() => setDesignStyleFilter(image.styleId || image.id)} aria-pressed={designStyleFilter === (image.styleId || image.id)} className={`rounded-full border px-3 py-2 text-xs font-semibold ${designStyleFilter === (image.styleId || image.id) ? 'border-blue-500 bg-blue-500/10 text-blue-500' : 'border-[var(--border)]'}`}>{image.label}</button>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {product.images
                .filter((image) => designStyleFilter === 'all' || (image.styleId || image.id) === designStyleFilter)
                .slice(0, visibleDesignCount)
                .map((image) => (
                image.videoSrc ? (
                  <article key={image.id} className={`overflow-hidden rounded-xl border ${selectedDesign?.id === image.id ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-[var(--border)]'}`}>
                    <video
                      src={image.videoSrc}
                      poster={image.src}
                      controls
                      muted
                      playsInline
                      preload="none"
                      aria-label={`${product.name}: ${image.label} fictional video sample preview`}
                      className="aspect-[3/4] w-full bg-slate-950 object-cover"
                      onClick={() => setSelectedDesign(image)}
                    />
                    <button type="button" onClick={() => setSelectedDesign(image)} className="block min-h-10 w-full p-2 text-left text-xs font-semibold">
                      {selectedDesign?.id === image.id ? 'Selected · ' : ''}{image.label}
                    </button>
                  </article>
                ) : (
                  <div key={image.id} className={`group overflow-hidden rounded-xl border ${selectedDesign?.id === image.id ? 'border-blue-500 ring-2 ring-blue-500/20' : 'border-[var(--border)]'}`}>
                    <button type="button" onClick={() => setSelectedSample(image)} className="block w-full text-left" aria-label={`Open ${image.label} full-screen preview`}>
                      <img src={image.src} alt={`${product.name}: ${image.label} fictional sample preview`} loading="lazy" decoding="async" className="aspect-[3/4] w-full object-cover transition group-hover:scale-[1.02]" />
                    </button>
                    <button type="button" onClick={() => {
                      setSelectedDesign(image)
                      setSelectedStyle(image.styleId || image.id)
                    }} className="block min-h-10 w-full p-2 text-left text-xs font-semibold">
                      {selectedDesign?.id === image.id ? 'Selected · ' : ''}{image.label}
                    </button>
                  </div>
                )
              ))}
            </div>
            {product.images.filter((image) => designStyleFilter === 'all' || (image.styleId || image.id) === designStyleFilter).length > visibleDesignCount && (
              <button type="button" onClick={() => setVisibleDesignCount((count) => count + 8)} className="mt-4 min-h-11 rounded-xl border border-[var(--border)] px-5 py-3 text-sm font-semibold hover:border-blue-500/50">
                Load more designs
              </button>
            )}
          </section>

          <section className="mt-7 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-lg font-semibold">Approximate personalized preview</h2>
              <span className="rounded-full bg-blue-500/10 px-2.5 py-1 text-[10px] font-semibold text-blue-600">Not final artwork</span>
            </div>
            <div className="mt-4 grid gap-4 sm:grid-cols-[180px_1fr]">
              <img src={approximatePreview} alt={`Approximate ${product.name} design preview`} className="mx-auto aspect-[3/4] w-40 rounded-xl border border-[var(--border)] object-cover sm:mx-0" />
              <div className="min-w-0 space-y-2 text-sm">
                <p><span className="font-medium">Event:</span> {fields.eventTitle || 'Add an event title'}</p>
                <p><span className="font-medium">Host:</span> {fields.hostName || 'Add host or organizer names'}</p>
                <p><span className="font-medium">Date:</span> {fields.eventDate || 'Add event date'}</p>
                <p><span className="font-medium">Venue:</span> {fields.venueName || 'Add venue name'}</p>
                <p className="pt-2 text-xs leading-5 text-[var(--muted)]">Customer text is treated as plain text. This approximate preview does not guarantee final typography, fit, translation or layout.</p>
              </div>
            </div>
          </section>
        </div>

        <aside className="h-fit space-y-4 lg:sticky lg:top-24">
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[var(--muted)]">Base price</p>
                <p className="mt-1 text-2xl font-bold">{formatStorePaise(product.basePrice * 100)}</p>
              </div>
              <p className="text-right text-xs text-[var(--muted)]">
                {product.invitationFormat === 'animated' ? 'MP4 video' : 'JPG · PNG · PDF'}
              </p>
            </div>
            <div className="mt-4 space-y-2 border-t border-[var(--border)] pt-4">
              {formatPriceLine('Base invitation', price.basePaise)}
              {formatPriceLine(`Non-English languages (${languages.filter((id) => id !== 'english').length})`, price.languagePaise)}
              {formatPriceLine(`Customer photos (${price.photoCount} × ₹19)`, price.photoPaise)}
              <div className="flex items-center justify-between gap-4 border-t border-[var(--border)] pt-3 font-semibold">
                <span>Live total</span>
                <span className="text-xl">{formatStorePaise(price.totalPaise)}</span>
              </div>
            </div>
            <p className="mt-3 text-xs leading-5 text-[var(--muted)]">English is included. Each unique non-English language costs ₹19; each selected customer photo costs ₹19. The server recalculates the total at checkout.</p>
          </section>

          <section id="customize" className="scroll-mt-24 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
            <h2 className="text-lg font-bold">Customize your invitation</h2>
            <p className="mt-1 text-xs text-[var(--muted)]">Complete required event information before adding this service to your cart.</p>

            <fieldset className="mt-5">
              <legend className="text-sm font-semibold">Choose a design style <span className="text-rose-600">*</span></legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {styles.map((style) => (
                  <label key={style.id} className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-xs ${selectedStyle === style.id ? 'border-blue-500 bg-blue-500/10' : 'border-[var(--border)]'}`}>
                    <input type="radio" name="invitation-style" value={style.id} checked={selectedStyle === style.id} onChange={() => setSelectedStyle(style.id)} className="accent-blue-600" />
                    {style.name}
                  </label>
                ))}
              </div>
            </fieldset>

            <label className="mt-5 block text-sm font-medium">
              Preferred color theme
              <select value={fields.colorTheme} onChange={(event) => updateField('colorTheme', event.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3">
                {['White and gold', 'Blush and rose', 'Sage and ivory', 'Navy and silver', 'Lavender', 'Black and gold', 'Custom colors'].map((color) => <option key={color}>{color}</option>)}
              </select>
            </label>
            <label className="mt-3 block text-sm font-medium">
              Custom design or color details
              <textarea value={fields.customTheme || ''} maxLength={500} onChange={(event) => updateField('customTheme', event.target.value)} rows={2} className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm" placeholder="Describe a custom theme or colors (optional)" />
            </label>

            <fieldset className="mt-5">
              <legend className="text-sm font-semibold">Languages <span className="text-rose-600">*</span></legend>
              <p className="mt-1 text-xs text-[var(--muted)]">Select one or more. English is included; other languages are fulfilled from your wording/design requirements, not automatically translated.</p>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {INVITATION_LANGUAGES.map((language) => (
                  <label key={language.id} className="flex min-h-10 items-center gap-2 rounded-lg border border-[var(--border)] px-3 py-2 text-xs">
                    <input type="checkbox" checked={languages.includes(language.id)} onChange={() => toggleLanguage(language.id)} className="accent-blue-600" />
                    <span className="flex-1">{language.name}</span>
                    <span className="text-[var(--muted)]">{language.additionalPaise ? '+₹19' : 'Included'}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            {languages.includes('other') && (
              <label className="mt-3 block text-sm font-medium">
                Custom language name <span className="text-rose-600">*</span>
                <input required value={fields.otherLanguage || ''} maxLength={60} onChange={(event) => updateField('otherLanguage', event.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3" />
              </label>
            )}
            <label className="mt-3 block text-sm font-medium">
              Exact wording in your selected language(s)
              <textarea value={fields.exactWording || ''} maxLength={3000} onChange={(event) => updateField('exactWording', event.target.value)} rows={3} dir="auto" className="mt-1.5 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm" placeholder="Paste wording exactly as you want it to appear (optional)" />
            </label>

            <div className="mt-5 border-t border-[var(--border)] pt-5">
              <h3 className="text-sm font-semibold">Event information</h3>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                {formFields.map((field) => (
                  <div key={field.id} className={field.multiline || field.id === 'venueAddress' || field.id === 'invitationMessage' ? 'sm:col-span-2' : ''}>
                    <InvitationField field={field} value={fields[field.id]} onChange={updateField} />
                  </div>
                ))}
              </div>
              <p className="mt-2 text-right text-xs text-[var(--muted)]">Fields marked * are required.</p>
            </div>

            <div className="mt-5 border-t border-[var(--border)] pt-5">
              <div className="flex items-center justify-between gap-3">
                <h3 className="text-sm font-semibold">Add customer photos</h3>
                <span className="text-xs font-medium">₹19 per photo</span>
              </div>
              <p className="mt-1 text-xs leading-5 text-[var(--muted)]">Optional · JPEG, PNG or WebP · up to five across the order · 10 MB per file. Photos stay private and are used only for fulfillment. We do not alter facial identity.</p>
              <label className="mt-3 flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-blue-500/50 px-3 py-2 text-sm font-semibold text-blue-600">
                <ImagePlus size={17} aria-hidden="true" />
                {isCheckingPhotos ? 'Checking photos…' : 'Choose photos'}
                <input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" multiple disabled={isCheckingPhotos || availableSlots === 0} onChange={handlePhotoSelection} className="sr-only" />
              </label>
              <p className="mt-2 text-xs text-[var(--muted)]">{customerDocuments.length + otherDocuments.length}/5 photo and document slots used across the order.</p>
              {customerDocuments.length > 0 && (
                <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {customerDocuments.map((document) => (
                    <li key={document.clientUploadId} className="overflow-hidden rounded-xl border border-[var(--border)]">
                      {photoUrls[document.clientUploadId] ? (
                        <img src={photoUrls[document.clientUploadId]} alt={`Private preview of ${document.fileName}`} className="aspect-square w-full object-cover" />
                      ) : (
                        <div className="grid aspect-square place-items-center bg-amber-500/10 p-3 text-center text-xs text-amber-800 dark:text-amber-100">Reselect after refresh</div>
                      )}
                      <div className="p-2">
                        <p className="truncate text-[10px] font-medium">{document.fileName}</p>
                        <p className="mt-1 text-[10px] text-[var(--muted)]">{formatStoreCustomerDocumentSize(document.fileSizeBytes)}</p>
                        <button type="button" onClick={() => removePhoto(document.clientUploadId)} className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-rose-600">
                          <Trash2 size={13} /> Remove photo
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
              {photoError && <p role="alert" className="mt-3 text-xs text-rose-600">{photoError}</p>}
              <p className="mt-3 text-xs leading-5 text-[var(--muted)]">Raw photo files are not stored in persistent browser storage. If you refresh before checkout, reselect the same files or remove them; pricing stays tied to the selected photo count.</p>
            </div>

            <div className="mt-5 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 text-xs leading-5">
              <p className="font-semibold">Delivery and revisions</p>
              <p className="mt-1 text-[var(--muted)]">Digital files only: {product.invitationFormat === 'animated' ? 'MP4 video' : 'JPG, PNG or PDF'}. No shipping or courier delivery. One minor revision is included for spelling, date, venue or small text corrections; major redesigns and additional revisions may be quoted separately with your approval.</p>
            </div>

            {!detailsComplete && (
              <p className="mt-4 text-xs text-amber-700 dark:text-amber-300" role="status">
                Complete required fields, select at least one language and enter an event date to continue.
              </p>
            )}
            {feedback && (
              <p role={feedback.success ? 'status' : 'alert'} className={`mt-4 rounded-xl p-3 text-sm ${feedback.success ? 'bg-emerald-500/10 text-emerald-800 dark:text-emerald-200' : 'bg-rose-500/10 text-rose-700 dark:text-rose-200'}`}>
                {feedback.message}
              </p>
            )}
            <div className="mt-5 grid gap-2 sm:grid-cols-2">
              <button type="button" disabled={!canPurchase} onClick={() => saveConfiguredInvitation(false)} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-[var(--border)] px-4 py-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50">
                <ShoppingCart size={17} /> {originalEntry ? 'Update Cart' : 'Add to Cart'}
              </button>
              <button type="button" disabled={!canPurchase} onClick={() => saveConfiguredInvitation(true)} className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
                {inCart ? 'Buy Now' : 'Buy Now'} <ArrowRight size={17} />
              </button>
            </div>
            {inCart && <Link to="/store/cart" className="mt-3 block text-center text-xs font-semibold text-blue-600 hover:underline">View your cart</Link>}
          </section>
        </aside>
      </section>

      <section className="mt-10">
        <ApprovedReviews title={`${product.name} verified customer reviews`} variant="product" productId={product.id} />
      </section>

      {relatedProducts.length > 0 && (
        <section className="mt-8">
          <h2 className="mb-5 text-2xl font-bold">Related invitations</h2>
          <div className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 lg:grid-cols-3">
            {relatedProducts.map((related) => <StoreProductCard key={related.id} product={related} />)}
          </div>
        </section>
      )}

      <section className="mt-10 rounded-2xl border border-[var(--border)] p-5">
        <h2 className="text-lg font-bold">Frequently asked questions</h2>
        <dl className="mt-4 space-y-4 text-sm">
          <div><dt className="font-semibold">Is this a printed card?</dt><dd className="mt-1 text-[var(--muted)]">No. This is a personalized digital invitation service. No physical item is printed or shipped.</dd></div>
          <div><dt className="font-semibold">Will my selected language be automatically translated?</dt><dd className="mt-1 text-[var(--muted)]">No automatic professional translation is promised. Provide exact wording or confirm language details with the fulfillment team.</dd></div>
          <div><dt className="font-semibold">Can I request changes?</dt><dd className="mt-1 text-[var(--muted)]">One minor revision is included for small text corrections. Major redesigns or additional revisions may be quoted for your approval.</dd></div>
        </dl>
      </section>

      {selectedSample && (
        <div className="fixed inset-0 z-[120] flex items-center justify-center bg-slate-950/85 p-4" role="dialog" aria-modal="true" aria-label={`${selectedSample.label} full-screen sample preview`} onMouseDown={(event) => {
          if (event.target === event.currentTarget) setSelectedSample(null)
        }}>
          <button type="button" onClick={() => setSelectedSample(null)} className="absolute right-4 top-4 z-10 rounded-full bg-white px-4 py-2 text-sm font-semibold text-slate-900">
            Close
          </button>
          <button type="button" aria-label="Previous design" onClick={() => {
            const index = product.images.findIndex((image) => image.id === selectedSample.id)
            setSelectedSample(product.images[(index - 1 + product.images.length) % product.images.length])
            setPreviewZoom(1)
          }} className="absolute left-4 top-1/2 z-10 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white text-slate-900">‹</button>
          <button type="button" aria-label="Next design" onClick={() => {
            const index = product.images.findIndex((image) => image.id === selectedSample.id)
            setSelectedSample(product.images[(index + 1) % product.images.length])
            setPreviewZoom(1)
          }} className="absolute right-4 top-1/2 z-10 grid h-11 w-11 -translate-y-1/2 place-items-center rounded-full bg-white text-slate-900">›</button>
          <div className="max-h-[90vh] max-w-[min(90vw,720px)] overflow-auto">
            <button type="button" onClick={() => setPreviewZoom((zoom) => zoom >= 2 ? 1 : zoom + 0.25)} className="mb-2 ml-auto block rounded-full bg-white/10 px-3 py-1.5 text-xs font-semibold text-white" aria-label="Zoom preview">
              Zoom {Math.round(previewZoom * 100)}%
            </button>
            {selectedSample.videoSrc ? (
              <video src={selectedSample.videoSrc} poster={selectedSample.src} controls autoPlay playsInline muted className="mx-auto max-h-[78vh] w-full rounded-xl bg-slate-950 object-contain" />
            ) : (
              <img src={selectedSample.src} alt={`${product.name} ${selectedSample.label} preview`} style={{ width: `${previewZoom * 100}%`, maxWidth: 'none' }} className="mx-auto max-h-[78vh] rounded-xl object-contain" />
            )}
            <p className="mt-2 flex items-center justify-center gap-2 text-center text-sm text-white"><Maximize2 size={15} />Sample preview · {selectedSample.label}</p>
            <button type="button" onClick={() => {
              setSelectedDesign(selectedSample)
              setSelectedStyle(selectedSample.styleId || selectedSample.id)
              setSelectedSample(null)
            }} className="mx-auto mt-3 block rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white">
              Select Design &amp; Customize
            </button>
          </div>
        </div>
      )}

      {!priceApproved && (
        <p className="sr-only">The listed proposed price must be approved before this invitation can be purchased.</p>
      )}
      <Link to="/store" className="mt-8 inline-flex items-center gap-2 text-sm font-semibold text-blue-600">
        <ArrowLeft size={16} /> Back to Store
      </Link>
    </div>
  )
}
