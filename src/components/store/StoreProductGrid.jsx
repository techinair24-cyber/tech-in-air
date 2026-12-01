
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  PackageOpen,
  SearchX,
  AlertCircle,
  RefreshCw,
  ArrowRight
} from 'lucide-react'

import StoreProductCard from '../StoreProductCard'
import StoreFilters from './StoreFilters'

import {
  storeProducts,
  getStoreProducts,
  getStoreCategory,
  RESUME_MARKETS,
  PRODUCT_STATUS
} from '../../data/storeProducts'
import { RESUME_JOB_ROLES } from '../../data/resumeConfiguration'

function ProductSkeleton() {
  return (
    <div className="animate-pulse overflow-hidden rounded-2xl border border-[var(--border)]">

      <div className="aspect-video bg-blue-500/10" />

      <div className="space-y-4 p-4">

        <div className="h-3 w-1/2 rounded bg-blue-500/10" />

        <div className="h-5 w-3/4 rounded bg-blue-500/10" />

        <div className="h-3 w-full rounded bg-blue-500/10" />

        <div className="h-3 w-2/3 rounded bg-blue-500/10" />

        <div className="h-7 w-1/3 rounded bg-blue-500/10" />

        <div className="h-11 w-full rounded-xl bg-blue-500/10" />

      </div>
    </div>
  )
}

export default function StoreProductGrid({
  products = storeProducts,
  category = 'all',
  onCategoryChange,
  loading = false,
  error = null,
  onRetry
}) {
  const [search, setSearch] = useState('')
  const [type, setType] = useState('all')
  const [sort, setSort] = useState('featured')
  const [subcategory, setSubcategory] = useState('all')
  const [countryCode, setCountryCode] = useState(null)

  const [localCategory, setLocalCategory] =
    useState(category)

  const activeCategory = onCategoryChange
    ? category
    : localCategory

  const changeCategory =
    onCategoryChange || setLocalCategory
  const categoryDetails = activeCategory === 'all'
    ? null
    : getStoreCategory(activeCategory)

  useEffect(() => {
    setSubcategory('all')
    setCountryCode(null)
  }, [activeCategory])

  const activeProducts = useMemo(() => {
    return products.filter(
      (product) =>
        product.status === PRODUCT_STATUS.ACTIVE
    )
  }, [products])

  const filteredProducts = useMemo(() => {
    return getStoreProducts({
      products: activeProducts,
      category: activeCategory,
      search,
      type,
      sort,
      subcategory,
      countryCode
    })
  }, [
    activeProducts,
    activeCategory,
    search,
    type,
    sort,
    subcategory,
    countryCode
  ])

  const hasFilters =
    search.trim() !== '' ||
    activeCategory !== 'all' ||
    type !== 'all' ||
    sort !== 'featured' ||
    subcategory !== 'all' ||
    Boolean(countryCode)

  function resetFilters() {
    setSearch('')
    changeCategory('all')
    setType('all')
    setSort('featured')
    setSubcategory('all')
    setCountryCode(null)
  }

  const gridClass =
    'grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 sm:gap-6'
  const preselectRole =
    RESUME_JOB_ROLES.find(
      (role) => role.name.toLowerCase() === search.trim().toLowerCase()
    )?.name || null

  return (
    <section
      id="store-catalogue"
      className="scroll-mt-28 py-12 sm:py-16"
      aria-busy={loading}
    >

      {/* Catalogue heading */}
      <div className="mb-8">

        <span className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-500">
          {categoryDetails ? 'Category collection' : 'Tech in Air Store'}
        </span>

        <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
          {categoryDetails?.name || 'Explore our products.'}
        </h2>

        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--muted)] sm:text-base">
          {categoryDetails?.description ||
            'Discover digital products, creative assets, professional services and technical solutions in one place.'}
        </p>

        {categoryDetails && (
          <button
            type="button"
            onClick={() => {
              resetFilters()
              window.requestAnimationFrame(() => {
                document.getElementById('store-categories')?.scrollIntoView({
                  behavior: 'smooth',
                  block: 'start'
                })
              })
            }}
            className="mt-4 inline-flex text-sm font-semibold text-blue-500 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500"
          >
            Back to all categories
          </button>
        )}

      </div>

      {categoryDetails?.subcategories?.length > 0 && (
        <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <label className="flex w-full max-w-sm flex-col gap-2 text-sm font-medium sm:w-auto">
            <span>Resume service</span>
            <select
              value={subcategory}
              onChange={(event) => setSubcategory(event.target.value)}
              className="h-12 rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 text-[var(--foreground)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
            >
              <option value="all">All resume services</option>
              {categoryDetails.subcategories.map((option) => (
                <option key={option.id} value={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
          </label>

          <fieldset>
            <legend className="mb-2 text-sm font-medium">
              Resume market
            </legend>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                aria-pressed={!countryCode}
                onClick={() => setCountryCode(null)}
                className={`min-h-10 rounded-full border px-3 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${
                  !countryCode
                    ? 'border-blue-500 bg-blue-500/10 text-blue-500'
                    : 'border-[var(--border)] text-[var(--foreground)] hover:border-blue-500/50'
                }`}
              >
                All markets
              </button>
              {RESUME_MARKETS.map((market) => (
                <button
                  key={market.id}
                  type="button"
                  aria-pressed={countryCode === market.id}
                  onClick={() => setCountryCode(market.id)}
                  className={`min-h-10 rounded-full border px-3 text-sm transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${
                    countryCode === market.id
                      ? 'border-blue-500 bg-blue-500/10 text-blue-500'
                      : 'border-[var(--border)] text-[var(--foreground)] hover:border-blue-500/50'
                  }`}
                >
                  <img
                    src={market.flag}
                    alt=""
                    aria-hidden="true"
                    className="mr-1.5 inline-block h-4 w-6 rounded-sm object-cover align-middle"
                  />
                  {market.name}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
      )}

      {/* Search, sort and filter controls */}
      <StoreFilters
        search={search}
        category={activeCategory}
        type={type}
        sort={sort}
        subcategory={subcategory}
        countryCode={countryCode}
        resultCount={filteredProducts.length}
        onSearchChange={setSearch}
        onCategoryChange={changeCategory}
        onTypeChange={setType}
        onSortChange={setSort}
        onReset={resetFilters}
      />

      {/* Catalogue content */}
      <div className="mt-8">

        {/* Loading state */}
        {loading ? (

          <div
            className={gridClass}
            role="status"
            aria-label="Loading store products"
          >
            {Array.from({ length: 8 }).map((_, index) => (
              <ProductSkeleton key={index} />
            ))}
          </div>

        ) : error ? (

          /* Error state */
          <div
            role="alert"
            className="rounded-2xl border border-red-500/20 bg-red-500/5 px-6 py-14 text-center"
          >

            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-red-500/10 text-red-500">
              <AlertCircle size={30} />
            </div>

            <h3 className="mt-5 text-xl font-semibold">
              Unable to load products
            </h3>

            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[var(--muted)]">
              We couldn't load the product catalogue.
              Please try again in a moment.
            </p>

            {onRetry && (
              <button
                type="button"
                onClick={onRetry}
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <RefreshCw size={17} />
                Try Again
              </button>
            )}

          </div>

        ) : activeProducts.length === 0 ? (

          /* Empty catalogue */
          <div className="rounded-3xl border border-[var(--border)] bg-blue-500/[0.03] px-6 py-16 text-center">

            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-blue-500/10 text-blue-500">
              <PackageOpen size={38} strokeWidth={1.5} />
            </div>

            <h3 className="mt-6 text-2xl font-bold">
              {countryCode
                ? `Coming soon for ${RESUME_MARKETS.find((market) => market.id === countryCode)?.name}`
                : categoryDetails
                  ? 'More options coming soon'
                  : 'Products coming soon'}
            </h3>

            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[var(--muted)]">
              {countryCode
                ? 'There are no approved packages for this market yet. You can explore another market or contact us about your requirements.'
                : 'We are preparing more approved products and services for this collection. Contact us if you have a specific requirement.'}
            </p>

            <Link
              to="/contact"
              className="mt-6 inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
            >
              Contact Us
              <ArrowRight size={17} />
            </Link>

          </div>

        ) : filteredProducts.length === 0 ? (

          /* No matching products */
          <div className="rounded-3xl border border-[var(--border)] px-6 py-16 text-center">

            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-blue-500/10 text-blue-500">
              <SearchX size={36} strokeWidth={1.5} />
            </div>

            <h3 className="mt-6 text-xl font-semibold">
              No matching products found
            </h3>

            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[var(--muted)]">
              Try another search term or change your
              filters to explore more products.
            </p>

            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-6 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700"
              >
                Clear Filters
              </button>
            )}

          </div>

        ) : (

          /* Responsive product grid */
          <div className={gridClass}>

            {filteredProducts.map((product) => (
              <StoreProductCard
                key={product.id || product.slug}
                product={product}
                countryCode={countryCode}
                preselectRole={preselectRole}
              />
            ))}

          </div>

        )}

      </div>

    </section>
  )
}
