import { useMemo, useState } from 'react'
import { Heart, MessageCircle, ShoppingCart } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getStoreProductCover } from '../../data/storeProductImages'

function optionLabel(option) {
  return String(option).replace(/\b\w/g, (character) => character.toUpperCase())
}

export default function GenericMarketplaceConfigurator({
  product,
  category,
  selectedPackage,
  onWishlist,
  inWishlist,
  feedback
}) {
  const [configuration, setConfiguration] = useState({})
  const [quantity, setQuantity] = useState(1)

  const completeConfiguration = useMemo(
    () => Object.keys(configuration).length > 0,
    [configuration]
  )
  const fields = product.configurationFields ||
    (product.configurationOptions || []).map((label) => ({
      id: label,
      label,
      type: /date|description|requirements|wording|names|colors|preferences/i.test(label)
        ? 'textarea'
        : 'text'
    }))

  const enquiryParams = new URLSearchParams({
    storeProduct: product.name,
    storeCategory: category?.name || '',
    configuration: Object.entries(configuration)
      .map(([key, value]) => `${key}: ${value}`)
      .join(', ')
  })

  function updateOption(option, value) {
    setConfiguration((previous) => ({
      ...previous,
      [option]: value
    }))
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
      <aside className="overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--card)]">
        {getStoreProductCover(product) ? (
          <img
            src={getStoreProductCover(product)}
            alt={product.name}
            loading="lazy"
            decoding="async"
            width={1200}
            height={900}
            className="aspect-[4/3] h-full w-full object-contain object-center"
          />
        ) : (
          <div className="grid aspect-[16/10] place-items-center bg-[var(--surface)] text-sm text-[var(--muted)]">
            Configuration preview
          </div>
        )}
      </aside>

      <section className="space-y-5">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
          <p className="text-xs font-semibold uppercase tracking-widest text-blue-500">
            {category?.name}
          </p>
          <h1 className="mt-2 text-3xl font-bold">{product.name}</h1>
          <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">
            {product.description}
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
          <h2 className="text-sm font-bold">Configure your requirements</h2>
          {product.outputDimension && (
            <p className="mt-2 text-xs text-[var(--muted)]">Output size: {product.outputDimension}</p>
          )}
          <div className="mt-4 grid gap-4 sm:grid-cols-2">
            {fields.map((field) => (
              <label key={field.id} className="text-sm font-medium">
                {field.label || optionLabel(field.id)}
                {field.type === 'planned-upload' ? (
                  <span className="mt-2 block rounded-xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-3 text-xs leading-5 text-[var(--muted)]">
                    Secure private upload will be available after this service is approved for launch. Do not send customer photos or brand files through the enquiry form.
                  </span>
                ) : field.type === 'select' ? (
                  <select
                    value={configuration[field.id] || ''}
                    onChange={(event) => updateOption(field.id, event.target.value)}
                    className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"
                  >
                    <option value="">Select an option</option>
                    {(field.options || []).map((option) => <option key={option}>{option}</option>)}
                  </select>
                ) : field.type === 'textarea' ? (
                  <textarea
                    rows={2}
                    value={configuration[field.id] || ''}
                    onChange={(event) => updateOption(field.id, event.target.value)}
                    className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"
                  />
                ) : (
                  <input
                    value={configuration[field.id] || ''}
                    onChange={(event) => updateOption(field.id, event.target.value)}
                    className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"
                  />
                )}
              </label>
            ))}
          </div>

          <label className="mt-5 block text-sm font-medium">
            Quantity
            <input
              type="number"
              min="1"
              max="100"
              value={quantity}
              onChange={(event) => setQuantity(Math.max(1, Number(event.target.value) || 1))}
              className="mt-2 w-full max-w-32 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm"
            />
          </label>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
          <p className="text-sm font-semibold">
            {selectedPackage ? 'Selected package pricing' : 'Contact for pricing'}
          </p>
          <p className="mt-2 text-xs leading-relaxed text-[var(--muted)]">
            Purchase or payment actions are disabled until this offering receives approved pricing and availability.
          </p>
          <div className="mt-5 grid grid-cols-[1fr_auto] gap-3">
            <Link
              to={`/contact?${enquiryParams.toString()}`}
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 text-sm font-semibold text-white"
            >
              <MessageCircle size={18} />
              Discuss Requirements
            </Link>
            <button
              type="button"
              aria-pressed={inWishlist}
              onClick={() => onWishlist({ ...configuration, quantity })}
              className="grid min-w-12 place-items-center rounded-xl border border-[var(--border)] text-red-500"
            >
              <Heart size={20} fill={inWishlist ? 'currentColor' : 'none'} />
            </button>
          </div>
          {!completeConfiguration && (
            <p className="mt-3 text-xs text-[var(--muted)]">
              You may save an enquiry interest or discuss requirements before all fields are complete.
            </p>
          )}
          {feedback?.message && (
            <p className="mt-3 text-sm" role="status">{feedback.message}</p>
          )}
        </div>

        <button
          type="button"
          disabled
          className="hidden items-center gap-2 rounded-xl opacity-50"
        >
          <ShoppingCart size={18} />
        </button>
      </section>
    </div>
  )
}
