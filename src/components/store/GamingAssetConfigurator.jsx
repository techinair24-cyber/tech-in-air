import { useState } from 'react'
import { ShoppingCart } from 'lucide-react'
import { useSearchParams } from 'react-router-dom'
import { useStore } from '../../context/StoreContext'
import {
  GAMING_STYLES,
  GAMING_OUTPUT_DIMENSIONS,
  SHARED_THUMBNAIL_CONTENT_CATEGORIES
} from '../../data/gamingAssets'
import { getStoreProductCover } from '../../data/storeProductImages'
import { formatStorePaise } from '../../lib/storePricing'
import {
  getStoreCustomerDocumentMimeType,
  hashStoreCustomerDocument
} from '../../lib/storeCustomerDocuments.mjs'

export default function GamingAssetConfigurator({ product }) {
  const [searchParams] = useSearchParams()
  const { addToCart } = useStore()
  const [styleId, setStyleId] = useState(GAMING_STYLES[0].id)
  const [customerPhoto, setCustomerPhoto] = useState(product.gamingType === 'thumbnail-photo')
  const [channelName, setChannelName] = useState('')
  const [gameName, setGameName] = useState('')
  const [contentCategory, setContentCategory] = useState('Gaming')
  const [platform, setPlatform] = useState('YouTube')
  const [videoTitle, setVideoTitle] = useState('')
  const [thumbnailText, setThumbnailText] = useState('')
  const [preferredColors, setPreferredColors] = useState('')
  const [characterOrScene, setCharacterOrScene] = useState('')
  const [additionalInstructions, setAdditionalInstructions] = useState('')
  const [customerRequirements, setCustomerRequirements] = useState('')
  const [customerDocuments, setCustomerDocuments] = useState([])
  const [documentFiles, setDocumentFiles] = useState(() => new Map())
  const [uploadError, setUploadError] = useState('')
  const [feedback, setFeedback] = useState(null)
  const isSharedThumbnail = product.id === 'gaming-thumbnail'
  const isCreatorKit = isSharedThumbnail && searchParams.get('category') === 'creator-kits'
  const customerPhotoDocument = customerDocuments.find((document) => document.role === 'customer-photo')
  const referenceImageDocument = customerDocuments.find((document) => document.role === 'reference-image')

  const basePaise = 4900
  const totalPaise = customerPhoto ? 5900 : basePaise
  const packageId = product.packages?.[0]?.id

  function changeStyle(nextStyle) {
    setStyleId(nextStyle)
  }

  async function selectPrivateImage(event, role) {
    const file = event.target.files?.[0]
    event.target.value = ''
    setUploadError('')
    if (!file) return
    const contentType = getStoreCustomerDocumentMimeType(file.name)
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(contentType) || file.size > 10 * 1024 * 1024 || file.size < 1) {
      setUploadError('Use a JPG, JPEG, PNG, or WebP image no larger than 10 MB.')
      return
    }
    try {
      const contentSha256 = await hashStoreCustomerDocument(file)
      const document = {
        clientUploadId: crypto.randomUUID(),
        productId: product.id,
        fileName: file.name,
        fileSizeBytes: file.size,
        contentType,
        contentSha256,
        role
      }
      setCustomerDocuments((previous) => [
        ...previous.filter((item) => item.role !== role),
        document
      ])
      setDocumentFiles((previous) => {
        const next = new Map(previous)
        for (const [id, record] of next) {
          if (record.role === role) next.delete(id)
        }
        next.set(document.clientUploadId, { file, contentSha256, role })
        return next
      })
    } catch {
      setUploadError('The selected image could not be checked. Select it again.')
    }
  }

  function removePrivateImage(role) {
    setCustomerDocuments((previous) => previous.filter((item) => item.role !== role))
    setDocumentFiles((previous) => {
      const next = new Map(previous)
      for (const [id, record] of next) {
        if (record.role === role) next.delete(id)
      }
      return next
    })
  }

  function addGamingToCart() {
    if (!channelName.trim() || (contentCategory === 'Gaming' && !gameName.trim())) {
      setFeedback({ success: false, message: 'Enter your channel or business name and the required game details.' })
      return
    }
    if (customerPhoto && !customerDocuments.some((document) => document.role === 'customer-photo')) {
      setFeedback({ success: false, message: 'Select your customer photo before adding this personalized thumbnail.' })
      return
    }
    const configuration = {
      configuration: {
        channelName: channelName.trim(),
        gameName: contentCategory === 'Gaming' ? gameName.trim() : '',
        platform,
        contentCategory,
        videoTitle: videoTitle.trim(),
        thumbnailText: thumbnailText.trim(),
        videoType: product.gamingType,
        designStyle: styleId,
        preferredColors: preferredColors.trim(),
        selectedDesign: `custom-${styleId}`,
        characterOrScene: characterOrScene.trim(),
        customerPhotoIncluded: customerPhoto ? 'yes' : 'no',
        customerPhotoUploadId: customerPhoto ? customerPhotoDocument?.clientUploadId || '' : '',
        referenceUploadId: referenceImageDocument?.clientUploadId || '',
        outputDimension: product.outputDimension,
        additionalInstructions: additionalInstructions.trim(),
        customerRequirements: customerRequirements.trim()
      },
      quantity: 1
    }
    const result = addToCart(product, packageId, null, configuration, {
      customerDocuments,
      filesById: documentFiles
    })
    setFeedback(result)
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(320px,.85fr)]">
      <section className="space-y-5">
        <div className="overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)]">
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

        <div>
          <label className="text-sm font-semibold" htmlFor="gaming-style-filter">Design style</label>
          <select id="gaming-style-filter" value={styleId} onChange={(event) => changeStyle(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3">
            {GAMING_STYLES.map((style) => <option key={style.id} value={style.id}>{style.name}</option>)}
          </select>
        </div>
        <p className="rounded-xl border border-[var(--border)] bg-[var(--card)] p-4 text-sm leading-6 text-[var(--muted)]">
          Original gaming artwork samples are being prepared. No procedural shape placeholders are shown. Choose a style above and describe the scene; private reference-image upload remains available below.
        </p>
      </section>

      <section className="space-y-5">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-500">{isCreatorKit ? 'Social Media Creator Kits' : 'Gaming customization'}</p>
          <h1 className="mt-2 text-2xl font-bold">{isCreatorKit ? 'YouTube Thumbnail' : product.name}</h1>
          <p className="mt-2 text-sm text-[var(--muted)]">{isCreatorKit ? 'One shared thumbnail service for gaming, live streaming, technology, vlog, education, entertainment, food, travel and business content.' : product.description}</p>
        </div>
        <div className="grid gap-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
          <label className="text-sm font-medium">{isSharedThumbnail ? 'Channel or business name' : 'Gaming channel name'} *<input value={channelName} onChange={(event) => setChannelName(event.target.value)} maxLength={80} className="mt-2 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3" /></label>
          {isSharedThumbnail && (
            <label className="text-sm font-medium">Platform
              <select value={platform} onChange={(event) => setPlatform(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3">
                {['YouTube', 'Twitch', 'Instagram', 'TikTok', 'Facebook', 'LinkedIn', 'Other'].map((option) => <option key={option}>{option}</option>)}
              </select>
            </label>
          )}
          {isSharedThumbnail && (
            <label className="text-sm font-medium">Content category
              <select value={contentCategory} onChange={(event) => setContentCategory(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3">
                {SHARED_THUMBNAIL_CONTENT_CATEGORIES.map((category) => <option key={category}>{category}</option>)}
              </select>
            </label>
          )}
          {(!isSharedThumbnail || contentCategory === 'Gaming') && (
            <label className="text-sm font-medium">Game name *<input value={gameName} onChange={(event) => setGameName(event.target.value)} maxLength={80} className="mt-2 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3" /></label>
          )}
          <label className="text-sm font-medium">Video title<input value={videoTitle} onChange={(event) => setVideoTitle(event.target.value)} maxLength={120} className="mt-2 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3" /></label>
          <label className="text-sm font-medium">Thumbnail text<input value={thumbnailText} onChange={(event) => setThumbnailText(event.target.value)} maxLength={60} className="mt-2 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3" /></label>
          <label className="text-sm font-medium">Preferred colors<input value={preferredColors} onChange={(event) => setPreferredColors(event.target.value)} maxLength={120} className="mt-2 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3" /></label>
          <label className="text-sm font-medium">Character or scene requirements<textarea rows={3} value={characterOrScene} onChange={(event) => setCharacterOrScene(event.target.value)} maxLength={1500} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3" /></label>
          <label className="text-sm font-medium">Additional instructions<textarea rows={3} value={additionalInstructions} onChange={(event) => setAdditionalInstructions(event.target.value)} maxLength={3000} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3" /></label>
          <label className="text-sm font-medium">Additional requirements<textarea rows={3} value={customerRequirements} onChange={(event) => setCustomerRequirements(event.target.value)} maxLength={5000} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3" /></label>
          {customerPhoto && (
            <div className="rounded-xl border border-[var(--border)] p-3">
              <p className="text-sm font-semibold">Customer photo <span className="text-red-500">*</span></p>
              <p className="mt-1 text-xs text-[var(--muted)]">Private JPG, JPEG, PNG, or WebP · 10 MB maximum</p>
              {customerDocuments.filter((document) => document.role === 'customer-photo').map((document) => (
                <div key={document.clientUploadId} className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-[var(--surface)] px-3 py-2 text-xs">
                  <span className="break-all">{document.fileName}</span>
                  <button type="button" onClick={() => removePrivateImage('customer-photo')} className="shrink-0 text-red-500">Remove</button>
                </div>
              ))}
              <label className="mt-3 flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-dashed border-blue-500/50 text-sm font-semibold text-blue-600">
                Choose private photo
                <input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => selectPrivateImage(event, 'customer-photo')} />
              </label>
            </div>
          )}
          <div className="rounded-xl border border-[var(--border)] p-3">
            <p className="text-sm font-semibold">Reference image <span className="text-xs font-normal text-[var(--muted)]">(Optional)</span></p>
            <p className="mt-1 text-xs text-[var(--muted)]">Private JPG, JPEG, PNG, or WebP · 10 MB maximum</p>
            {customerDocuments.filter((document) => document.role === 'reference-image').map((document) => (
              <div key={document.clientUploadId} className="mt-3 flex items-center justify-between gap-3 rounded-lg bg-[var(--surface)] px-3 py-2 text-xs">
                <span className="break-all">{document.fileName}</span>
                <button type="button" onClick={() => removePrivateImage('reference-image')} className="shrink-0 text-red-500">Remove</button>
              </div>
            ))}
            <label className="mt-3 flex min-h-11 cursor-pointer items-center justify-center rounded-lg border border-dashed border-blue-500/50 text-sm font-semibold text-blue-600">
              Choose reference image
              <input type="file" accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp" className="sr-only" onChange={(event) => selectPrivateImage(event, 'reference-image')} />
            </label>
          </div>
          {uploadError && <p className="text-sm text-red-500" role="alert">{uploadError}</p>}
          {product.gamingType !== 'shorts-reels-thumbnail' && (
            <label className="flex items-center gap-3 rounded-xl border border-[var(--border)] p-3 text-sm font-medium">
              <input type="checkbox" checked={customerPhoto} onChange={(event) => {
                setCustomerPhoto(event.target.checked)
                if (!event.target.checked) removePrivateImage('customer-photo')
              }} />
              Include customer photo (+₹10)
            </label>
          )}
          {product.gamingType === 'shorts-reels-thumbnail' && (
            <label className="flex items-center gap-3 rounded-xl border border-[var(--border)] p-3 text-sm font-medium">
              <input type="checkbox" checked={customerPhoto} onChange={(event) => {
                setCustomerPhoto(event.target.checked)
                if (!event.target.checked) removePrivateImage('customer-photo')
              }} />
              Include customer photo (+₹10)
            </label>
          )}
        </div>

        <div className="rounded-2xl border border-blue-500/30 bg-blue-500/[0.05] p-5">
          <p className="text-sm font-semibold">Required output</p>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {Object.values(GAMING_OUTPUT_DIMENSIONS).find((option) => option.id === product.outputDimension)?.label}
          </p>
          <div className="mt-4 space-y-2 text-sm">
            <div className="flex justify-between"><span>Base thumbnail</span><strong>{formatStorePaise(basePaise)}</strong></div>
            {customerPhoto && <div className="flex justify-between"><span>Customer photo upgrade</span><strong>+{formatStorePaise(1000)}</strong></div>}
            <div className="flex justify-between border-t border-[var(--border)] pt-3 text-base"><span>Total</span><strong>{formatStorePaise(totalPaise)}</strong></div>
          </div>
          <button type="button" onClick={addGamingToCart} className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-blue-600 text-sm font-semibold text-white">
            <ShoppingCart size={18} /> Add to Cart
          </button>
          {feedback?.message && <p className={`mt-3 text-sm ${feedback.success ? 'text-emerald-600' : 'text-red-500'}`} role="status">{feedback.message}</p>}
        </div>
      </section>
    </div>
  )
}
