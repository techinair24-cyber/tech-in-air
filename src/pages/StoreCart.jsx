
import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowLeft,
  ArrowRight,
  ShoppingCart,
  Trash2,
  Heart,
  Download,
  ShieldCheck,
  Package,
  AlertCircle
} from 'lucide-react'

import { useStore } from '../context/StoreContext'

import {
  storeProducts,
  getStoreCategory,
  PRODUCT_TYPE_LABELS,
  PRODUCT_TYPES
} from '../data/storeProducts'
import {
  formatStorePaise,
  getPriceBreakdown,
  STORE_TAX_ENABLED,
  STORE_TAX_RATE
} from '../lib/storePricing'
import { getStoreProductCover } from '../data/storeProductImages'
import {
  RESUME_EMPLOYMENT_SECTORS,
  RESUME_INDUSTRIES,
  RESUME_JOB_ROLES,
  RESUME_EXPERIENCE_LEVELS,
  RESUME_TYPES
} from '../data/resumeConfiguration'
import { getStoreEntryKey } from '../lib/storeCartEntries'
import StoreCustomerInputs from '../components/store/StoreCustomerInputs'
import { INVITATION_DIGITAL_NOTICE, INVITATION_LANGUAGES } from '../data/digitalInvitations'

function CartItem({ product }) {
  const {
    removeFromCart,
    addToWishlist,
    isInWishlist,
    cart,
    getCartDocumentFileRecord,
    updateCartCustomerData
  } = useStore()
  const [customerRequirements, setCustomerRequirements] = useState(
    product.customerRequirements || ''
  )
  const [customerDocuments, setCustomerDocuments] = useState(
    product.customerDocuments || []
  )
  const [documentFiles, setDocumentFiles] = useState(() => new Map(
    (product.customerDocuments || [])
      .map((document) => [
        document.clientUploadId,
        getCartDocumentFileRecord(document.clientUploadId)
      ])
      .filter(([, record]) => record)
  ))
  const [detailFeedback, setDetailFeedback] = useState('')
  const currentEntryKey = getStoreEntryKey(product.cartEntry)
  const otherDocuments = cart
    .filter((entry) => getStoreEntryKey(entry) !== currentEntryKey)
    .flatMap((entry) => entry.customerDocuments || [])

  const category = getStoreCategory(product.categoryId)

  const packageOption = product.selectedPackage
  const countryCode = product.selectedCountry?.id ||
    product.cartEntry?.countryCode ||
    null
  const priceBreakdown = getPriceBreakdown(packageOption)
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
  const saved = isInWishlist(
    product.slug,
    packageOption.id,
    countryCode,
    resumeConfiguration
  )

  const image = getStoreProductCover(product) || category?.image

  const productUrl =
    `/store/product/${encodeURIComponent(product.slug)}`
  const editParams = new URLSearchParams({
    edit: '1',
    cartItemId: product.cartEntry?.cartItemId || ''
  })

  function saveRequirements() {
    const result = updateCartCustomerData(product.cartEntry, product.id, {
      customerRequirements
    })
    if (!result.success) setDetailFeedback(result.message)
  }

  function updateDocuments(documents, filesById) {
    const result = updateCartCustomerData(product.cartEntry, product.id, {
      customerDocuments: documents,
      filesById
    })
    if (!result.success) {
      setDetailFeedback(result.message)
      return
    }
    setCustomerDocuments(documents)
    setDocumentFiles(filesById)
    setDetailFeedback('')
  }

  function moveToWishlist() {
    const result = addToWishlist(
      product,
      packageOption.id,
      countryCode,
      resumeConfiguration
    )

    if (result.success) {
      removeFromCart(product.cartEntry)
    }
  }

  return (
    <article className="rounded-2xl border border-[var(--foreground)]/10 bg-[var(--bg)] p-4 sm:p-5">

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">

        {/* Product image */}
        <Link
          to={productUrl}
          className="relative flex aspect-[4/3] w-full shrink-0 items-center justify-center overflow-hidden rounded-xl bg-[var(--surface)] sm:w-36"
        >
          <Package
            size={32}
            className="absolute text-blue-500/40"
          />

          {image && (
            <img
              src={image}
              alt={product.name}
              loading="lazy"
              decoding="async"
              width={1200}
              height={900}
              onError={(event) => {
                event.currentTarget.style.display = 'none'
              }}
              className="relative h-full w-full object-contain object-center"
            />
          )}
        </Link>

        {/* Product information */}
        <div className="min-w-0 flex-1">

          <p className="text-xs font-semibold text-blue-500">
            {category?.name}
          </p>

          <Link
            to={productUrl}
            className="mt-2 block text-lg font-semibold leading-snug hover:text-blue-500"
          >
            {product.name}
          </Link>

          <div className="mt-3 inline-flex items-center gap-2 rounded-lg bg-blue-500/10 px-3 py-1.5 text-xs font-medium text-blue-500">
            {product.type === PRODUCT_TYPES.DIGITAL ? (
              <Download size={14} />
            ) : (
              <Package size={14} />
            )}

            {PRODUCT_TYPE_LABELS[product.type]}

          </div>

          <div className="mt-3 rounded-xl bg-[var(--surface)] p-3 text-sm">
            <p className="font-semibold">{packageOption.name}</p>
            {product.selectedCountry && (
              <p className="mt-1 text-xs text-[var(--muted)]">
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
              <dl className="mt-2 grid gap-1 text-xs text-[var(--muted)]">
                {product.careerServiceType === 'resume' || product.careerServiceType === 'complete' ? <div>
                  Resume type: {RESUME_TYPES.find(
                    (resumeType) => resumeType.id === resumeConfiguration.resumeTypeId
                  )?.name || 'Select when editing'}
                </div> : null}
                {product.cartEntry.sectorId && <div>
                  Sector: {RESUME_EMPLOYMENT_SECTORS.find((item) => item.id === product.cartEntry.sectorId)?.name || 'To be confirmed'}
                </div>}
                {product.cartEntry.industryId && <div>
                  Industry: {RESUME_INDUSTRIES.find((item) => item.id === product.cartEntry.industryId)?.name || 'To be confirmed'}
                </div>}
                {(product.cartEntry.jobRoleId || product.cartEntry.otherJobRole) && <div>
                  Role: {RESUME_JOB_ROLES.find((item) => item.id === product.cartEntry.jobRoleId)?.name ||
                    product.cartEntry.otherJobRole || 'To be confirmed'}
                </div>}
                {product.cartEntry.experienceLevelId && <div>
                  Experience: {RESUME_EXPERIENCE_LEVELS.find((item) => item.id === product.cartEntry.experienceLevelId)?.name || 'To be confirmed'}
                </div>}
                {product.careerServiceType === 'linkedin' &&
                  product.cartEntry.configuration?.linkedinServiceOption && (
                  <div>LinkedIn: {product.cartEntry.configuration.linkedinServiceOption === 'complete-setup' ? 'Complete profile setup' : 'Existing profile optimization'}</div>
                )}
                {product.cartEntry.configuration?.serviceId && (
                  <div>Service: {packageOption.name}</div>
                )}
                {product.cartEntry.configuration?.deliverySpeed && (
                  <div>Delivery: {product.cartEntry.configuration.deliverySpeed === 'priority' ? 'Priority' : 'Standard'}</div>
                )}
                {product.careerPricing?.lines?.map((line) => (
                  <div key={line.label} className="flex justify-between gap-3">
                    <span>{line.label}</span>
                    <span>{line.included ? 'Included' : formatStorePaise(line.amountPaise)}</span>
                  </div>
                ))}
              </dl>
            )}
            {product.categoryId === 'invitations' && (
              <dl className="mt-2 grid gap-1 text-xs text-[var(--muted)]">
                <div>Design: {product.cartEntry.configuration?.designId || 'To be confirmed'}</div>
                <div>
                  Languages: {(product.cartEntry.configuration?.languages || [])
                    .map((id) => INVITATION_LANGUAGES.find((item) => item.id === id)?.name || id)
                    .join(', ') || 'Not selected'}
                </div>
                <div>Customer photos: {product.invitationPricing?.photoCount || 0}</div>
                <div>Event: {product.cartEntry.configuration?.eventTitle || 'Details saved'}</div>
                <div>Date: {product.cartEntry.configuration?.eventDate || 'Not specified'}</div>
                {(product.customerDocuments || []).length > 0 && (
                  <div className="break-all">
                    Private photo files: {product.customerDocuments.map((document) => document.fileName).join(', ')}
                  </div>
                )}
              </dl>
            )}
          </div>

        </div>

        {/* Product price */}
        <div className="shrink-0 sm:text-right">

          <p className="text-xl font-bold">
            {product.categoryId === 'career' &&
            (packageOption?.price === null || packageOption?.price === undefined)
              ? 'Contact for pricing'
              : formatStorePaise(priceBreakdown.subtotalPaise)}
          </p>

          {priceBreakdown.hasDiscount && (
            <p className="mt-1 text-sm line-through opacity-50">
              {formatStorePaise(priceBreakdown.basePaise)}
            </p>
          )}

        </div>

      </div>

      {product.categoryId === 'career' && (
        <div className="mt-5 border-t border-[var(--foreground)]/10 pt-5">
          <StoreCustomerInputs
            productId={product.id}
            serviceName={product.name}
            customerRequirements={customerRequirements}
            customerDocuments={customerDocuments}
            filesById={documentFiles}
            otherDocumentCount={otherDocuments.length}
            duplicateDocuments={otherDocuments}
            onRequirementsChange={setCustomerRequirements}
            onRequirementsBlur={saveRequirements}
            onDocumentsChange={updateDocuments}
          />
          {detailFeedback && (
            <p role="alert" className="mt-3 text-sm text-red-600">
              {detailFeedback}
            </p>
          )}
        </div>
      )}

      {/* Cart item actions */}
      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-3 border-t border-[var(--foreground)]/10 pt-4">

        <button
          type="button"
          onClick={() => removeFromCart(product.cartEntry)}
          className="inline-flex items-center gap-2 text-xs font-medium text-red-500 transition hover:text-red-600"
        >
          <Trash2 size={16} />
          Remove
        </button>

        <button
          type="button"
          onClick={moveToWishlist}
          className="inline-flex items-center gap-2 text-xs font-medium opacity-70 transition hover:text-blue-500 hover:opacity-100"
        >
          <Heart
            size={16}
            fill={saved ? 'currentColor' : 'none'}
          />

          {saved
            ? 'Move to saved items'
            : 'Save for later'}
        </button>

        <Link
          to={`${productUrl}?${editParams.toString()}`}
          className="ml-auto text-xs font-semibold text-blue-500"
        >
          Edit configuration
        </Link>

      </div>

    </article>
  )
}

export default function StoreCart() {
  const {
    cart,
    getCartProducts,
    getCartPricingBreakdown,
    removeFromCart,
    clearCart
  } = useStore()

  const products = getCartProducts(storeProducts)
  const pricing = getCartPricingBreakdown(storeProducts)
  const hasUnpricedItems = products.some((product) =>
    product.selectedPackage &&
    (product.selectedPackage.price === null ||
      product.selectedPackage.price === undefined)
  )
  const unavailableItems = cart.filter((entry) =>
    !products.some(
      (product) =>
        product.cartEntry.productSlug === entry.productSlug &&
        product.cartEntry.packageId === entry.packageId &&
        product.cartEntry.countryCode === entry.countryCode
    )
  )

  function removeUnavailableItems() {
    unavailableItems.forEach(removeFromCart)
  }

  function handleClearCart() {
    if (window.confirm('Remove all products from your cart?')) {
      clearCart()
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

        <span aria-current="page">Shopping Cart</span>
      </nav>

      {/* Page heading */}
      <div className="mb-10 flex flex-wrap items-end justify-between gap-5">

        <div>
          <span className="text-xs font-semibold uppercase tracking-widest text-blue-500">
            Tech in Air Store
          </span>

          <h1 className="mt-3 text-3xl font-bold tracking-tight sm:text-5xl">
            Shopping Cart
          </h1>

          <p className="mt-3 text-sm opacity-60">
            Review your selected products and service packages.
          </p>
        </div>

        {products.some((product) => product.categoryId === 'invitations') && (
          <div className="mb-6 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-4 text-sm leading-6">
            <strong>Digital Product Only.</strong>{' '}
            {INVITATION_DIGITAL_NOTICE.replace(/^Digital Product Only\.\s*/, '')}
          </div>
        )}

        <Link
          to="/store"
          className="inline-flex items-center gap-2 text-sm font-semibold text-blue-500"
        >
          <ArrowLeft size={17} />
          Continue Shopping
        </Link>

      </div>

      {/* Unavailable products */}
      {unavailableItems.length > 0 && (
        <div className="mb-6 flex flex-wrap items-center gap-4 rounded-xl border border-amber-500/20 bg-amber-500/10 p-4">

          <AlertCircle
            size={22}
            className="shrink-0 text-amber-500"
          />

          <div className="flex-1">
            <p className="text-sm font-semibold">
              Some products are unavailable
            </p>

            <p className="mt-1 text-xs opacity-70">
              {unavailableItems.length} saved cart item(s)
              are currently unavailable and excluded
              from your subtotal.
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

      {products.length === 0 ? (

        /* Empty cart */
        <section className="rounded-3xl border border-[var(--foreground)]/10 px-6 py-20 text-center">

          <div className="mx-auto flex h-28 w-28 items-center justify-center rounded-3xl bg-blue-500/10 text-blue-500">
            <ShoppingCart size={50} strokeWidth={1.3} />
          </div>

          <h2 className="mt-7 text-2xl font-bold">
            Your cart is empty
          </h2>

          <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed opacity-60">
            Explore products and service packages and
            add your selections to the cart.
          </p>

          <Link
            to="/store"
            className="mt-7 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-blue-700"
          >
            Explore Store
            <ArrowRight size={18} />
          </Link>

          <Link
            to="/store/wishlist"
            className="mx-auto mt-5 block w-fit text-sm font-semibold text-blue-500"
          >
            View Wishlist
          </Link>

        </section>

      ) : (

        <div className="grid items-start gap-8 lg:grid-cols-[1fr_360px]">

          {/* Cart products */}
          <section>

            <div className="mb-5 flex items-center justify-between gap-4">

              <h2 className="text-lg font-bold">
                {products.length}{' '}
                {products.length === 1 ? 'Item' : 'Items'}
              </h2>

              <button
                type="button"
                onClick={handleClearCart}
                className="text-xs font-medium text-red-500"
              >
                Clear Cart
              </button>

            </div>

            <div className="space-y-4">

              {products.map((product) => (
                <CartItem
                  key={getStoreEntryKey(product.cartEntry)}
                  product={product}
                />
              ))}

            </div>

            {/* Digital delivery notice */}
            <div className="mt-6 flex items-start gap-4 rounded-2xl border border-blue-500/15 bg-blue-500/5 p-5">

              <Download
                size={25}
                className="shrink-0 text-blue-500"
              />

              <div>
                <h3 className="text-sm font-semibold">
                  Digital service checkout
                </h3>

                <p className="mt-2 text-xs leading-relaxed opacity-70">
                  Continue to review customer details and your order. Online
                  payment remains disabled until the Store policies and
                  backend readiness checks are complete.
                </p>
              </div>

            </div>

          </section>

          {/* Order summary */}
          <aside className="rounded-2xl border border-[var(--foreground)]/10 bg-[var(--bg)] p-6 lg:sticky lg:top-28">

            <h2 className="text-xl font-bold">
              Order Summary
            </h2>

            <div className="mt-6 space-y-4 text-sm">

              <div className="flex justify-between gap-4">
                <span className="opacity-60">
                  Items ({products.length})
                </span>

                <span className="font-medium">
                  {hasUnpricedItems
                    ? 'Contact for pricing'
                    : formatStorePaise(pricing.basePaise)}
                </span>
              </div>

              {pricing.discountPaise > 0 && (
                <div className="flex justify-between gap-4 text-emerald-500">
                  <span>Product discount</span>

                  <span className="font-medium">
                    -{formatStorePaise(pricing.discountPaise)}
                  </span>
                </div>
              )}

              <div className="flex justify-between gap-4">
                <span className="opacity-60">
                  Shipping
                </span>

                <span className="font-medium">
                  Not applicable
                </span>
              </div>

            </div>

            <div className="my-6 border-t border-[var(--foreground)]/10" />

            <div className="flex items-center justify-between gap-4">

              <span className="font-semibold">
                Subtotal
              </span>

              <span className="text-2xl font-bold">
                {hasUnpricedItems
                  ? 'Contact for pricing'
                  : formatStorePaise(pricing.subtotalPaise)}
              </span>

            </div>

            {STORE_TAX_ENABLED && (
              <div className="mt-4 flex justify-between gap-4 text-sm">
                <span className="text-[var(--muted)]">
                  Tax ({STORE_TAX_RATE * 100}%)
                </span>
                <span className="font-medium">
                  {formatStorePaise(pricing.taxPaise)}
                </span>
              </div>
            )}

            <div className="mt-4 flex items-center justify-between gap-4 border-t border-[var(--border)] pt-4">
              <span className="font-semibold">
                Total
              </span>
              <span className="text-2xl font-bold">
                {hasUnpricedItems
                  ? 'Contact for pricing'
                  : formatStorePaise(pricing.totalPaise)}
              </span>
            </div>

            {pricing.discountPaise > 0 && (
              <div className="mt-4 rounded-lg bg-emerald-500/10 p-3 text-center text-xs font-semibold text-emerald-500">
                Product savings: {formatStorePaise(pricing.discountPaise)}
              </div>
            )}

            <p className="mt-4 text-xs leading-relaxed opacity-60">
              Tax collection is disabled. Final order details will be
              confirmed before any payment is enabled.
            </p>

            <Link
              to="/store/checkout"
              className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-4 text-sm font-semibold text-white transition hover:bg-blue-700"
            >
              Review Checkout
              <ArrowRight size={18} />
            </Link>

            <p className="mt-3 text-center text-xs opacity-60">
              Payments are not active. You will not be charged.
            </p>

            <div className="mt-6 flex items-center justify-center gap-2 border-t border-[var(--foreground)]/10 pt-5 text-xs opacity-60">
              <ShieldCheck size={18} className="text-blue-500" />
              Review your order before purchasing
            </div>

            <Link
              to="/store/wishlist"
              className="mt-5 flex items-center justify-center gap-2 text-sm font-medium text-blue-500"
            >
              <Heart size={16} />
              View Wishlist
            </Link>

          </aside>

        </div>

      )}

    </div>
  )
}
