import { useMemo, useState } from 'react'
import { ImageOff, ShoppingCart, ChevronLeft, ChevronRight } from 'lucide-react'
import { useStore } from '../../context/StoreContext'
import { GAMING_STYLES, GAMING_SAMPLES, GAMING_OUTPUT_DIMENSIONS } from '../../data/gamingAssets'
import { createGamingSampleDataUrl } from '../../lib/gamingArtwork'
import { formatStorePaise } from '../../lib/storePricing'

export default function GamingAssetConfigurator({ product }) {
  const { addToCart } = useStore()
  const [styleId, setStyleId] = useState('all')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [customerPhoto, setCustomerPhoto] = useState(product.gamingType === 'thumbnail-photo')
  const [channelName, setChannelName] = useState('')
  const [gameName, setGameName] = useState('')
  const [videoTitle, setVideoTitle] = useState('')
  const [thumbnailText, setThumbnailText] = useState('')
  const [preferredColors, setPreferredColors] = useState('')
  const [characterOrScene, setCharacterOrScene] = useState('')
  const [additionalInstructions, setAdditionalInstructions] = useState('')
  const [feedback, setFeedback] = useState(null)

  const filteredSamples = useMemo(
    () => styleId === 'all'
      ? GAMING_SAMPLES
      : GAMING_SAMPLES.filter((sample) => sample.styleId === styleId),
    [styleId]
  )
  const selectedSample = filteredSamples[selectedIndex] || filteredSamples[0]
  const basePaise = 4900
  const totalPaise = customerPhoto ? 5900 : basePaise
  const packageId = product.packages?.[0]?.id

  function changeStyle(nextStyle) {
    setStyleId(nextStyle)
    setSelectedIndex(0)
  }

  function addGamingToCart() {
    if (!channelName.trim() || !gameName.trim() || !selectedSample) {
      setFeedback({ success: false, message: 'Enter a channel name, game name and selected design.' })
      return
    }
    const configuration = {
      configuration: {
        channelName: channelName.trim(),
        gameName: gameName.trim(),
        videoTitle: videoTitle.trim(),
        thumbnailText: thumbnailText.trim(),
        videoType: product.gamingType,
        designStyle: selectedSample.styleId,
        preferredColors: preferredColors.trim(),
        selectedDesign: selectedSample.id,
        characterOrScene: characterOrScene.trim(),
        customerPhotoIncluded: customerPhoto ? 'yes' : 'no',
        outputDimension: product.outputDimension,
        additionalInstructions: additionalInstructions.trim()
      },
      quantity: 1
    }
    const result = addToCart(product, packageId, null, configuration)
    setFeedback(result)
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,1.15fr)_minmax(320px,.85fr)]">
      <section className="space-y-5">
        <div className="overflow-hidden rounded-3xl border border-[var(--border)] bg-slate-950">
          {selectedSample ? (
            <img
              src={createGamingSampleDataUrl(selectedSample, product.name)}
              alt={`${selectedSample.label} fictional gaming sample`}
              className="aspect-video w-full object-contain"
            />
          ) : (
            <div className="grid aspect-video place-items-center text-slate-400">
              <ImageOff />
            </div>
          )}
          <div className="flex items-center justify-between px-4 py-3 text-white">
            <button type="button" aria-label="Previous design" onClick={() => setSelectedIndex((selectedIndex - 1 + filteredSamples.length) % filteredSamples.length)} className="grid h-10 w-10 place-items-center rounded-full border border-white/20">
              <ChevronLeft size={18} />
            </button>
            <p className="text-sm font-semibold">{selectedSample?.label || 'No design'} <span className="ml-2 text-xs text-white/60">{selectedIndex + 1} / {filteredSamples.length}</span></p>
            <button type="button" aria-label="Next design" onClick={() => setSelectedIndex((selectedIndex + 1) % filteredSamples.length)} className="grid h-10 w-10 place-items-center rounded-full border border-white/20">
              <ChevronRight size={18} />
            </button>
          </div>
        </div>

        <div>
          <label className="text-sm font-semibold" htmlFor="gaming-style-filter">Style</label>
          <select id="gaming-style-filter" value={styleId} onChange={(event) => changeStyle(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-3">
            <option value="all">All gaming styles</option>
            {GAMING_STYLES.map((style) => <option key={style.id} value={style.id}>{style.name}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {filteredSamples.slice(0, 12).map((sample, index) => (
            <button key={sample.id} type="button" onClick={() => setSelectedIndex(index)} aria-pressed={sample.id === selectedSample?.id} className={`overflow-hidden rounded-xl border ${sample.id === selectedSample?.id ? 'border-blue-500 ring-2 ring-blue-500/30' : 'border-[var(--border)]'}`}>
              <img src={createGamingSampleDataUrl(sample, product.name)} alt="" loading="lazy" className="aspect-video w-full object-cover" />
            </button>
          ))}
        </div>
      </section>

      <section className="space-y-5">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-500">Gaming customization</p>
          <h1 className="mt-2 text-2xl font-bold">{product.name}</h1>
          <p className="mt-2 text-sm text-[var(--muted)]">{product.description}</p>
        </div>
        <div className="grid gap-4 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
          <label className="text-sm font-medium">Gaming channel name *<input value={channelName} onChange={(event) => setChannelName(event.target.value)} maxLength={80} className="mt-2 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3" /></label>
          <label className="text-sm font-medium">Game name *<input value={gameName} onChange={(event) => setGameName(event.target.value)} maxLength={80} className="mt-2 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3" /></label>
          <label className="text-sm font-medium">Video title<input value={videoTitle} onChange={(event) => setVideoTitle(event.target.value)} maxLength={120} className="mt-2 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3" /></label>
          <label className="text-sm font-medium">Thumbnail text<input value={thumbnailText} onChange={(event) => setThumbnailText(event.target.value)} maxLength={60} className="mt-2 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3" /></label>
          <label className="text-sm font-medium">Preferred colors<input value={preferredColors} onChange={(event) => setPreferredColors(event.target.value)} maxLength={120} className="mt-2 h-11 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3" /></label>
          <label className="text-sm font-medium">Character or scene requirements<textarea rows={3} value={characterOrScene} onChange={(event) => setCharacterOrScene(event.target.value)} maxLength={1500} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3" /></label>
          <label className="text-sm font-medium">Additional instructions<textarea rows={3} value={additionalInstructions} onChange={(event) => setAdditionalInstructions(event.target.value)} maxLength={3000} className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3" /></label>
          {product.gamingType !== 'shorts-reels-thumbnail' && (
            <label className="flex items-center gap-3 rounded-xl border border-[var(--border)] p-3 text-sm font-medium">
              <input type="checkbox" checked={customerPhoto} onChange={(event) => setCustomerPhoto(event.target.checked)} />
              Include customer photo (+₹10)
            </label>
          )}
          {product.gamingType === 'shorts-reels-thumbnail' && (
            <label className="flex items-center gap-3 rounded-xl border border-[var(--border)] p-3 text-sm font-medium">
              <input type="checkbox" checked={customerPhoto} onChange={(event) => setCustomerPhoto(event.target.checked)} />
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
