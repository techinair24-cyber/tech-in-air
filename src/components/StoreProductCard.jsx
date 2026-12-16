
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  Download,
  ShoppingBag,
  Heart,
  Sparkles,
  ImageOff
} from 'lucide-react'

import {
  getStoreCategory,
  getProductStartingPackage,
  RESUME_MARKETS,
  PRODUCT_TYPES,
  PRODUCT_TYPE_LABELS
} from '../data/storeProducts'
import { getStoreProductCover } from '../data/storeProductImages'
import {
  formatStorePaise,
  getPriceBreakdown
} from '../lib/storePricing'
import { useStore } from '../context/StoreContext'

export default function StoreProductCard({
  product,
  countryCode = null,
  preselectRole = null
}) {
  const [failedImage, setFailedImage] = useState(null)
  const { toggleWishlist, isInWishlist } = useStore()

  if (!product) return null

  const category = getStoreCategory(product.categoryId)

  const isDigital =
    product.type === PRODUCT_TYPES.DIGITAL

  const TypeIcon = isDigital ? Download : ShoppingBag

  const coverImage = getStoreProductCover(product)
  const image = coverImage ||
    (product.status === 'coming-soon' && product.artworkPath
      ? ''
      : category?.image || '')

  const startingPackage =
    getProductStartingPackage(product, countryCode)
  const packageMarket = RESUME_MARKETS.find(
    (market) => market.id === startingPackage?.countryCode
  )?.name
  const packageCountryCode =
    startingPackage?.countryCode || countryCode
  const inWishlist = isInWishlist(
    product.slug,
    startingPackage?.id,
    packageCountryCode,
    {}
  )
  const priceBreakdown = startingPackage
    ? getPriceBreakdown(startingPackage)
    : null
  const hasDiscount = Boolean(priceBreakdown?.hasDiscount)
  const currentPrice = priceBreakdown?.subtotalPaise ?? null
  const originalPrice = priceBreakdown?.basePaise ?? null

  const discountPercentage = hasDiscount
    ? Math.round(
        ((originalPrice - currentPrice) / originalPrice) * 100
      )
    : 0

  const productSearchParams = new URLSearchParams()
  if (preselectRole) productSearchParams.set('role', preselectRole)
  if (product.categoryListings?.[product.categoryId]) {
    productSearchParams.set('category', product.categoryId)
  }
  const productQuery = productSearchParams.toString()
  const productUrl =
    `/store/product/${encodeURIComponent(product.slug)}${productQuery ? `?${productQuery}` : ''}`

  return (
    <article className="group relative flex h-full min-w-0 flex-col overflow-hidden rounded-[20px] border border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] shadow-sm transition-all duration-300 hover:-translate-y-1 hover:border-blue-500/40 hover:shadow-xl dark:shadow-[0_8px_24px_rgba(0,0,0,0.18)] dark:hover:shadow-[0_18px_38px_rgba(0,0,0,0.32)]">

      {/* Product preview */}
      <Link
        to={productUrl}
        aria-label={`View ${product.name}`}
        className="relative block aspect-[4/3] overflow-hidden bg-[var(--surface)]"
      >
        {image && failedImage !== image ? (
          <img
            src={image}
            alt={product.name}
            loading="lazy"
            decoding="async"
            width={1200}
            height={900}
            onError={() => setFailedImage(image)}
            className="h-full w-full object-contain object-center"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-blue-500/50">
            <ImageOff size={42} strokeWidth={1.4} />
          </div>
        )}

        {/* Product type */}
        <div className="absolute left-3 top-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/75 px-2.5 py-1 text-[10px] font-semibold text-white shadow-sm backdrop-blur-md">
            <TypeIcon size={13} />

            {PRODUCT_TYPE_LABELS[product.type] ||
              'Digital Product'}
          </span>
        </div>

        {/* Discount */}
        {hasDiscount && (
          <span className="absolute right-3 top-14 rounded-full bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white shadow-sm">
            {discountPercentage}% OFF
          </span>
        )}

        {/* Featured product */}
        {product.categoryId === 'invitations' && product.priceApproval === 'proposed' && (
          <span className="absolute bottom-3 right-3 rounded-full border border-amber-200/30 bg-slate-950/80 px-2.5 py-1.5 text-[10px] font-semibold text-amber-100 shadow-sm backdrop-blur-md">
            Proposed price
          </span>
        )}

        {product.featured && (
          <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/80 px-2.5 py-1.5 text-[10px] font-semibold text-white shadow-sm backdrop-blur-md">
            <Sparkles size={13} />
            Featured
          </span>
        )}

        {product.status === 'coming-soon' && (
          <span className="absolute bottom-3 right-3 rounded-full bg-slate-950/85 px-2.5 py-1.5 text-[10px] font-semibold text-white">
            Coming Soon
          </span>
        )}
      </Link>

      <button
        type="button"
        aria-label={
          inWishlist
            ? `Remove ${product.name} from wishlist`
            : `Add ${product.name} to wishlist`
        }
        aria-pressed={inWishlist}
        onClick={() =>
          toggleWishlist(
            product,
            startingPackage?.id,
            packageCountryCode
          )
        }
        className={`absolute right-3 top-3 z-10 grid h-10 w-10 place-items-center rounded-full border border-white/20 shadow-lg backdrop-blur-md transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${
          inWishlist
            ? 'bg-slate-950/85 text-rose-300'
            : 'bg-slate-950/70 text-white hover:bg-slate-950/90'
        }`}
      >
        <Heart size={18} fill={inWishlist ? 'currentColor' : 'none'} />
      </button>

      {/* Product information */}
      <div className="flex flex-1 flex-col p-4 sm:p-5">

        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-blue-500">
          {category?.name || 'Tech in Air Store'}
        </p>

        <Link
          to={productUrl}
          className="mt-2 block"
        >
          <h3 className="line-clamp-2 text-[1.05rem] font-semibold leading-snug tracking-tight transition-colors group-hover:text-blue-500">
            {product.name}
          </h3>
        </Link>

        <p className="mt-2 min-h-[2.8rem] line-clamp-2 break-words text-sm leading-relaxed text-[var(--muted)]">
          {product.shortDescription ||
            product.description ||
            'Explore product details to learn more.'}
        </p>

        {/* Product tags */}
        {Array.isArray(product.tags) &&
          product.tags.length > 0 && (
            <div className="mt-4 flex flex-wrap gap-1.5">
              {product.tags.slice(0, 3).map((tag, index) => (
                <span
                  key={`${tag}-${index}`}
                  className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-2 py-1 text-[10px] font-medium text-[var(--muted)]"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}

        {/* Pricing */}
        <div className="mt-auto pt-5">

          <div className="border-t border-[var(--border)] pt-4">

            <div className="flex flex-wrap items-baseline gap-2">

              <span className="text-[1.35rem] font-bold leading-none tracking-tight text-[var(--foreground)]">
                {currentPrice === null
                  ? product.status === 'coming-soon' ? 'Coming Soon' : 'Contact for pricing'
                  : product.categoryId === 'invitations' && product.priceApproval === 'proposed'
                    ? `Proposed ${formatStorePaise(currentPrice)}`
                    : product.categoryId === 'career'
                    ? `From ${formatStorePaise(currentPrice)}`
                    : `${packageMarket ? `${packageMarket} · ` : ''}From ${formatStorePaise(currentPrice)}`}
              </span>

              {hasDiscount && (
                <span className="text-sm text-[var(--muted)] line-through">
                  {formatStorePaise(originalPrice)}
                </span>
              )}

            </div>
            {product.categoryId === 'career' && currentPrice !== null && (
              <p className="mt-2 text-[10px] leading-4 text-[var(--muted)]">
                Starting price applies to eligible configurations only.
              </p>
            )}

            {/* Product details button */}
            {product.categoryId === 'invitations' ? (
              <div className="mt-4 grid grid-cols-2 gap-2">
                <Link
                  to={`${productUrl}#designs`}
                  className="flex min-h-11 items-center justify-center gap-1 rounded-xl border border-[var(--border)] px-2 py-2 text-center text-xs font-semibold text-[var(--foreground)] transition hover:border-blue-500/50"
                >
                  Choose Style
                </Link>
                <Link
                  to={`${productUrl}#customize`}
                  className="flex min-h-11 items-center justify-center gap-1 rounded-xl bg-[var(--primary-button-bg)] px-2 py-2 text-center text-xs font-semibold text-white transition hover:bg-blue-700"
                >
                  Customize Now
                  <ArrowUpRight size={15} strokeWidth={1.8} />
                </Link>
              </div>
            ) : (
              <Link
                to={productUrl}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--primary-button-bg)] px-4 py-3 text-sm font-semibold text-white transition-colors duration-200 hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
              >
                {product.status === 'coming-soon'
                  ? 'View planned service'
                  : product.categoryId === 'career'
                  ? 'Configure Resume Service'
                  : 'View Details'}
                <ArrowUpRight size={17} strokeWidth={1.8} />
              </Link>
            )}

          </div>
        </div>
      </div>
    </article>
  )
}
