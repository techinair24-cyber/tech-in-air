
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  Heart,
  ShoppingCart,
  ArrowLeft,
  ArrowRight,
  Trash2,
  Package,
  Download,
  CheckCircle2,
  AlertCircle
} from 'lucide-react'

import { useStore } from '../context/StoreContext'

import {
  storeProducts,
  getStoreCategory,
  getProductStartingPackage,
  isPackagePurchasable,
  RESUME_MARKETS,
  PRODUCT_TYPES,
  PRODUCT_TYPE_LABELS
} from '../data/storeProducts'
import {
  formatStorePaise,
  getPriceBreakdown
} from '../lib/storePricing'
import { getStoreProductCover } from '../data/storeProductImages'
import {
  RESUME_EMPLOYMENT_SECTORS,
  RESUME_INDUSTRIES,
  RESUME_JOB_ROLES,
  RESUME_EXPERIENCE_LEVELS,
  RESUME_TYPES
} from '../data/resumeConfiguration'

function WishlistItem({ product }) {
  const {
    removeFromWishlist,
    addToCart,
    isInCart
  } = useStore()

  const [feedback, setFeedback] = useState(null)
  const [imageFailed, setImageFailed] = useState(false)

  const category = getStoreCategory(product.categoryId)

  const isDigital =
    product.type === PRODUCT_TYPES.DIGITAL

  const countryCode = product.selectedCountry?.id ||
    product.cartEntry?.countryCode ||
    null
  const startingPackage =
    getProductStartingPackage(product, countryCode)
  const pricePackage = product.selectedPackage || startingPackage
  const priceBreakdown = pricePackage
    ? getPriceBreakdown(pricePackage)
    : null
  const priceCountryName = RESUME_MARKETS.find(
    (market) => market.id === pricePackage?.countryCode
  )?.name
  const resumeConfiguration = {
    resumeTypeId: product.cartEntry?.resumeTypeId || null,
    sectorId: product.cartEntry?.sectorId || null,
    industryId: product.cartEntry?.industryId || null,
    jobRoleId: product.cartEntry?.jobRoleId || null,
    otherJobRole: product.cartEntry?.otherJobRole || null,
    experienceLevelId: product.cartEntry?.experienceLevelId || null,
    addOnIds: product.cartEntry?.addOnIds || [],
    configuration: product.cartEntry?.configuration || {}
  }
  const canMoveToCart = isPackagePurchasable(product.selectedPackage)
  const inCart = isInCart(
    product.slug,
    product.selectedPackage?.id,
    countryCode,
    resumeConfiguration
  )

  const image = getStoreProductCover(product) || category?.image

  const productUrl = (() => {
    const path = `/store/product/${encodeURIComponent(product.slug)}`
    if (product.categoryId !== 'career') return path
    const params = new URLSearchParams({
      resumeTypeId: resumeConfiguration.resumeTypeId || '',
      country: countryCode || '',
      package: product.cartEntry?.packageId || '',
      sector: resumeConfiguration.sectorId || '',
      industry: resumeConfiguration.industryId || '',
      roleId: resumeConfiguration.jobRoleId || '',
      otherRole: resumeConfiguration.otherJobRole || '',
      experience: resumeConfiguration.experienceLevelId || '',
      addOns: resumeConfiguration.addOnIds.join(','),
      serviceConfig: JSON.stringify({
        ...resumeConfiguration,
        ...product.cartEntry?.configuration
      })
    })
    return `${path}?${params.toString()}`
  })()

  const hasPrice = priceBreakdown?.subtotalPaise !== null &&
    priceBreakdown?.subtotalPaise !== undefined
  const hasDiscount = Boolean(priceBreakdown?.hasDiscount)
  const currentPrice = priceBreakdown?.subtotalPaise ?? null
  const originalPrice = priceBreakdown?.basePaise ?? null

  function handleMoveToCart() {
    const result = addToCart(
      product,
      product.selectedPackage?.id,
      countryCode,
      resumeConfiguration
    )

    if (result.success) {
      removeFromWishlist(product.cartEntry)
    } else {
      setFeedback(result.message)
    }
  }

  return (
    <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--card)] transition duration-300 hover:-translate-y-1 hover:border-blue-500/40 hover:shadow-xl">

      {/* Product image */}
      <div className="relative">

        <Link
          to={productUrl}
          className="flex aspect-[4/3] items-center justify-center overflow-hidden bg-[var(--surface)]"
        >
          {image && !imageFailed ? (
            <img
              src={image}
              alt={product.name}
              loading="lazy"
              decoding="async"
              width={1200}
              height={900}
              onError={() => setImageFailed(true)}
              className="h-full w-full object-contain object-center"
            />
          ) : (
            <Package
              size={48}
              strokeWidth={1.3}
              className="text-blue-500/40"
            />
          )}
        </Link>

        {/* Remove from wishlist */}
        <button
          type="button"
          aria-label={`Remove ${product.name} from wishlist`}
          onClick={() => removeFromWishlist(product.cartEntry)}
          className="absolute right-3 top-3 rounded-full bg-[var(--card)] p-3 text-red-500 shadow-lg transition hover:bg-red-500/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
        >
          <Heart size={19} fill="currentColor" />
        </button>

        {hasDiscount && (
          <span className="absolute left-3 top-3 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white">
            {Math.round(
              ((originalPrice - currentPrice) / originalPrice) * 100
            )}% OFF
          </span>
        )}

      </div>

      {/* Product information */}
      <div className="flex flex-1 flex-col p-5">

        <p className="text-xs font-semibold text-blue-500">
          {category?.name}
        </p>

        <Link
          to={productUrl}
          className="mt-2 text-lg font-bold leading-snug hover:text-blue-500"
        >
          {product.name}
        </Link>

        {product.cartEntry.packageId && !product.selectedPackage && (
          <p className="mt-2 rounded-lg bg-amber-500/10 p-3 text-xs leading-relaxed text-amber-700 dark:text-amber-300">
            This saved package is no longer available. Choose a current
            package on the details page before moving it to your cart.
          </p>
        )}

        <p className="mt-3 line-clamp-2 text-sm leading-relaxed opacity-60">
          {product.shortDescription || product.description}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">

          {isDigital ? (
            <Download size={15} />
          ) : (
            <Package size={15} />
          )}

          {PRODUCT_TYPE_LABELS[product.type]}

        </div>

        {product.selectedPackage && (
          <div className="mt-3 rounded-xl bg-[var(--surface)] p-3 text-xs">
            <p className="font-semibold">
              {product.selectedPackage.name}
            </p>
            {product.selectedCountry && (
              <p className="mt-1 text-[var(--muted)]">
                <img
                  src={product.selectedCountry.flag}
                  alt=""
                  aria-hidden="true"
                  className="mr-1 inline-block h-3.5 w-5 rounded-sm object-cover align-middle"
                />
                {product.selectedCountry.name}
              </p>
            )}
            {product.categoryId === 'career' && (
              <dl className="mt-2 space-y-1 text-[var(--muted)]">
                <div>
                  Resume type: {RESUME_TYPES.find(
                    (resumeType) => resumeType.id === resumeConfiguration.resumeTypeId
                  )?.name || 'Select when configuring'}
                </div>
                {product.cartEntry?.sectorId && <div>{RESUME_EMPLOYMENT_SECTORS.find((item) => item.id === product.cartEntry.sectorId)?.name}</div>}
                {product.cartEntry?.industryId && <div>{RESUME_INDUSTRIES.find((item) => item.id === product.cartEntry.industryId)?.name}</div>}
                {(product.cartEntry?.jobRoleId || product.cartEntry?.otherJobRole) && <div>{RESUME_JOB_ROLES.find((item) => item.id === product.cartEntry.jobRoleId)?.name || product.cartEntry.otherJobRole}</div>}
                {product.cartEntry?.experienceLevelId && <div>{RESUME_EXPERIENCE_LEVELS.find((item) => item.id === product.cartEntry.experienceLevelId)?.name}</div>}
                {product.cartEntry?.configuration?.linkedinServiceOption && <div>LinkedIn: {product.cartEntry.configuration.linkedinServiceOption === 'complete-setup' ? 'Complete profile setup' : 'Existing profile optimization'}</div>}
                {product.cartEntry?.configuration?.deliverySpeed && <div>Delivery: {product.cartEntry.configuration.deliverySpeed === 'priority' ? 'Priority' : 'Standard'}</div>}
                {product.careerPricing?.lines?.map((line) => (
                  <div key={line.label} className="flex justify-between gap-3">
                    <span>{line.label}</span>
                    <span>{line.included ? 'Included' : formatStorePaise(line.amountPaise)}</span>
                  </div>
                ))}
              </dl>
            )}
          </div>
        )}

        {/* Price */}
        <div className="mt-auto pt-5">

          {hasPrice && (
            <p className="mb-1 text-xs opacity-60">
              {product.selectedPackage
                ? 'Selected package price'
                : `Starting from${priceCountryName ? ` · ${priceCountryName}` : ''}`}
            </p>
          )}

          <div className="flex flex-wrap items-baseline gap-2">

            <span className="text-2xl font-bold">
              {currentPrice === null
                ? 'Contact for pricing'
                : formatStorePaise(currentPrice)}
            </span>

            {hasDiscount && (
              <span className="text-sm line-through opacity-50">
                {formatStorePaise(originalPrice)}
              </span>
            )}

          </div>

        </div>

        {/* Product actions */}
        <div className="mt-5 space-y-3">

          {isDigital ? (
            inCart ? (
              <Link
                to="/store/cart"
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700"
              >
                <CheckCircle2 size={18} />
                View Cart
              </Link>
            ) : (
              canMoveToCart ? (
                <button
                  type="button"
                  onClick={handleMoveToCart}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
                >
                  <ShoppingCart size={18} />
                  Move to Cart
                </button>
              ) : (
                <Link
                  to={productUrl}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
                >
                  <ShoppingCart size={18} />
                  Choose a package
                </Link>
              )
            )
          ) : (
            canMoveToCart ? (
              inCart ? (
                <Link
                  to="/store/cart"
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-700"
                >
                  <CheckCircle2 size={18} />
                  View Cart
                </Link>
              ) : (
                <button
                  type="button"
                  onClick={handleMoveToCart}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
                >
                  <ShoppingCart size={18} />
                  Move to Cart
                </button>
              )
            ) : (
              <Link
                to={productUrl}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
              >
                <Package size={18} />
                Choose a package
              </Link>
            )
          )}

          {!product.selectedPackage && (
            <p className="text-center text-xs text-[var(--muted)]">
              Choose a published package on the details page to add it
              to your cart.
            </p>
          )}

          <Link
            to={productUrl}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-[var(--foreground)]/15 px-4 py-3 text-sm font-medium transition hover:border-blue-500/40 hover:text-blue-500"
          >
            View Details
            <ArrowRight size={16} />
          </Link>

          {feedback && (
            <p
              role="alert"
              className="rounded-lg bg-red-500/10 p-3 text-xs text-red-500"
            >
              {feedback}
            </p>
          )}

        </div>

      </div>

    </article>
  )
}

export default function StoreWishlist() {
  const {
    wishlist,
    getWishlistProducts,
    removeFromWishlist,
    clearWishlist,
    cartCount
  } = useStore()

  const products = getWishlistProducts(storeProducts)

  const unavailableItems = wishlist.filter((entry) =>
    !products.some(
      (product) =>
        product.cartEntry.productSlug === entry.productSlug &&
        product.cartEntry.packageId === entry.packageId &&
        product.cartEntry.countryCode === entry.countryCode
    )
  )

  function removeUnavailableItems() {
    unavailableItems.forEach(removeFromWishlist)
  }

  function handleClearWishlist() {
    if (
      window.confirm(
        'Remove all saved products from your wishlist?'
      )
    ) {
      clearWishlist()
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 pb-20 pt-8 sm:px-6 lg:px-8">

      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="mb-8 flex items-center gap-2 text-xs opacity-60"
      >
        <Link to="/" className="hover:text-blue-500">
          Home
        </Link>

        <span>/</span>

        <Link to="/store" className="hover:text-blue-500">
          Store
        </Link>

        <span>/</span>

        <span aria-current="page">
          Wishlist
        </span>
      </nav>

      {/* Wishlist heading */}
      <section className="relative isolate overflow-hidden rounded-3xl border border-blue-500/15 bg-blue-500/5 p-7 sm:p-10">

        <div className="pointer-events-none absolute -right-10 -top-10 h-64 w-64 rounded-full bg-blue-500/10 blur-[70px]" />

        <div className="relative flex flex-wrap items-center justify-between gap-6">

          <div>

            <div className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-widest text-blue-500">
              <Heart size={16} />
              Your favourites
            </div>

            <h1 className="mt-4 text-3xl font-bold tracking-tight sm:text-5xl">
              My Wishlist
            </h1>

            <p className="mt-4 max-w-xl text-sm leading-relaxed opacity-70">
              Keep your favourite digital products and
              professional services in one place.
            </p>

          </div>

          <Link
            to="/store/cart"
            className="inline-flex items-center gap-3 rounded-xl bg-blue-600 px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-blue-700"
          >
            <ShoppingCart size={19} />
            View Cart

            <span className="rounded-full bg-white/20 px-2 py-1 text-xs">
              {cartCount}
            </span>
          </Link>

        </div>

      </section>

      {/* Unavailable saved products */}
      {unavailableItems.length > 0 && (
        <div className="mt-6 flex flex-wrap items-center gap-4 rounded-xl border border-amber-500/20 bg-amber-500/10 p-4">

          <AlertCircle
            size={22}
            className="shrink-0 text-amber-500"
          />

          <div className="flex-1">

            <p className="text-sm font-semibold">
              Some saved products are unavailable
            </p>

            <p className="mt-1 text-xs opacity-70">
              {unavailableItems.length} saved item(s)
              are currently unavailable.
            </p>

          </div>

          <button
            type="button"
            onClick={removeUnavailableItems}
            className="text-xs font-semibold text-amber-600"
          >
            Remove unavailable items
          </button>

        </div>
      )}

      {/* Wishlist toolbar */}
      <div className="my-8 flex flex-wrap items-center justify-between gap-4">

        <Link
          to="/store"
          className="inline-flex items-center gap-2 text-sm font-semibold text-blue-500"
        >
          <ArrowLeft size={17} />
          Continue Shopping
        </Link>

        <div className="flex items-center gap-5">

          <span className="text-sm opacity-60">
            {products.length}{' '}
            {products.length === 1
              ? 'saved item'
              : 'saved items'}
          </span>

          {wishlist.length > 0 && (
            <button
              type="button"
              onClick={handleClearWishlist}
              className="inline-flex items-center gap-2 text-xs font-medium text-red-500"
            >
              <Trash2 size={15} />
              Clear Wishlist
            </button>
          )}

        </div>

      </div>

      {products.length === 0 ? (

        /* Empty wishlist */
        <section className="rounded-3xl border border-[var(--foreground)]/10 px-6 py-20 text-center">

          <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-3xl bg-red-500/10 text-red-500">
            <Heart size={50} strokeWidth={1.3} />
          </div>

          <h2 className="mt-7 text-2xl font-bold">
            Your wishlist is empty
          </h2>

          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed opacity-60">
            Discover something you like?
            Save it to your wishlist and come back anytime.
          </p>

          <Link
            to="/store"
            className="mt-7 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-blue-700"
          >
            Explore Store
            <ArrowRight size={18} />
          </Link>

        </section>

      ) : (

        /* Saved products grid */
        <section
          aria-label="Saved products"
          className="grid grid-cols-1 gap-5 min-[420px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4"
        >
          {products.map((product) => (
            <WishlistItem
              key={`${product.slug}:${product.cartEntry.packageId}:${product.cartEntry.countryCode}`}
              product={product}
            />
          ))}
        </section>

      )}

    </div>
  )
}
