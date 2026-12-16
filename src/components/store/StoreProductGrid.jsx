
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
  getStoreProductCategoryIds,
  getStoreProductForCategory,
  getStoreCategory,
  RESUME_MARKETS,
  PRODUCT_STATUS
} from '../../data/storeProducts'
import { RESUME_JOB_ROLES } from '../../data/resumeConfiguration'
import {
  INVITATION_DIGITAL_NOTICE,
  INVITATION_LANGUAGES,
  INVITATION_STYLES
} from '../../data/digitalInvitations'
import { GAMING_STYLES } from '../../data/gamingAssets'

function ProductSkeleton() {
  return (
    <div className="animate-pulse overflow-hidden rounded-2xl border border-[var(--border)]">

      <div className="aspect-[4/3] bg-blue-500/10" />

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
  const [invitationFormat, setInvitationFormat] = useState('all')
  const [invitationStyle, setInvitationStyle] = useState('all')
  const [invitationLanguage, setInvitationLanguage] = useState('all')
  const [minimumPrice, setMinimumPrice] = useState('')
  const [maximumPrice, setMaximumPrice] = useState('')
  const [gamingStyle, setGamingStyle] = useState('all')
  const [gamingType, setGamingType] = useState('all')
  const [visibleCount, setVisibleCount] = useState(8)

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
    setInvitationFormat('all')
    setInvitationStyle('all')
    setInvitationLanguage('all')
    setMinimumPrice('')
    setMaximumPrice('')
    setGamingStyle('all')
    setGamingType('all')
  }, [activeCategory])

  useEffect(() => {
    setVisibleCount(8)
  }, [
    activeCategory,
    search,
    type,
    sort,
    subcategory,
    countryCode,
    invitationFormat,
    invitationStyle,
    invitationLanguage,
    minimumPrice,
    maximumPrice
    ,
    gamingStyle,
    gamingType
  ])

  const activeProducts = useMemo(() => {
    return products.filter(
      (product) =>
        product.status === PRODUCT_STATUS.ACTIVE ||
        product.status === PRODUCT_STATUS.COMING_SOON
    )
  }, [products])
  const categoryProducts = useMemo(() => activeCategory === 'all'
    ? activeProducts
    : activeProducts.filter((product) => getStoreProductCategoryIds(product).includes(activeCategory)),
  [activeProducts, activeCategory])

  const filteredProducts = useMemo(() => {
    const matchedProducts = getStoreProducts({
      products: activeProducts,
      category: activeCategory,
      search,
      type,
      sort,
      subcategory,
      countryCode
    })
    return matchedProducts.filter((product) => {
      if (activeCategory === 'gaming') {
        const price = Number(product.basePrice || 0)
        const typeMatches = gamingType === 'all' ||
          product.gamingType === gamingType ||
          (gamingType === 'draft' && product.status === PRODUCT_STATUS.COMING_SOON)
        const styleMatches = gamingStyle === 'all' ||
          product.tags?.some((tag) => tag.toLowerCase() === gamingStyle.replace(/-/g, ' '))
        return typeMatches && styleMatches &&
          (minimumPrice === '' || price >= Number(minimumPrice)) &&
          (maximumPrice === '' || price >= 0 && price <= Number(maximumPrice))
      }
      if (activeCategory !== 'invitations') return true
      const price = Number(product.basePrice)
      return (
        (invitationFormat === 'all' || product.invitationFormat === invitationFormat) &&
        (invitationStyle === 'all' || product.styleIds?.includes(invitationStyle)) &&
        (invitationLanguage === 'all' || product.supportedLanguages?.includes(invitationLanguage)) &&
        (minimumPrice === '' || price >= Number(minimumPrice)) &&
        (maximumPrice === '' || price <= Number(maximumPrice))
      )
    })
  }, [
    activeProducts,
    activeCategory,
    search,
    type,
    sort,
    subcategory,
    countryCode,
    invitationFormat,
    invitationStyle,
    invitationLanguage,
    minimumPrice,
    maximumPrice,
    gamingStyle,
    gamingType
  ])

  const hasFilters =
    search.trim() !== '' ||
    activeCategory !== 'all' ||
    type !== 'all' ||
    sort !== 'featured' ||
    subcategory !== 'all' ||
    Boolean(countryCode) ||
    invitationFormat !== 'all' ||
    invitationStyle !== 'all' ||
    invitationLanguage !== 'all' ||
    minimumPrice !== '' ||
    maximumPrice !== '' ||
    gamingStyle !== 'all' ||
    gamingType !== 'all'

  function resetFilters() {
    setSearch('')
    changeCategory('all')
    setType('all')
    setSort('featured')
    setSubcategory('all')
    setCountryCode(null)
    setInvitationFormat('all')
    setInvitationStyle('all')
    setInvitationLanguage('all')
    setMinimumPrice('')
    setMaximumPrice('')
    setGamingStyle('all')
    setGamingType('all')
  }

  const gridClass =
    'grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 sm:gap-6'
  const preselectRole =
    RESUME_JOB_ROLES.find(
      (role) => role.name.toLowerCase() === search.trim().toLowerCase()
    )?.name || null
  const availableCategoryIds = [...new Set(
    activeProducts.flatMap(getStoreProductCategoryIds)
  )]
  const categoryTabs = [
    { id: 'all', name: 'All Products' },
    ...availableCategoryIds
      .map((id) => getStoreCategory(id))
      .filter(Boolean)
      .map((item) => ({ id: item.id, name: item.name }))
  ]
  const featuredProducts = ['career', 'invitations', 'gaming', 'creator-kits'].map((categoryId) => {
    const categoryProducts = activeProducts.filter((product) => getStoreProductCategoryIds(product).includes(categoryId))
    const featured = categoryProducts.find((product) => product.featured) || categoryProducts[0] || null
    return getStoreProductForCategory(featured, categoryId)
  }).filter(Boolean)
  const isInitialAllView = activeCategory === 'all' &&
    search.trim() === '' &&
    type === 'all' &&
    sort === 'featured' &&
    subcategory === 'all' &&
    !countryCode &&
    invitationFormat === 'all' &&
    invitationStyle === 'all' &&
    invitationLanguage === 'all' &&
    minimumPrice === '' &&
    maximumPrice === ''
  const availableInvitationStyles = INVITATION_STYLES.filter((style) =>
    activeProducts.some((product) =>
      product.categoryId === 'invitations' &&
      product.styleIds?.includes(style.id) &&
      (subcategory === 'all' || product.subcategoryId === subcategory)
    )
  )
  const visibleProducts = filteredProducts.slice(0, visibleCount)
  const displayedProducts = isInitialAllView ? featuredProducts : visibleProducts
  const customFilterCount = Number(invitationFormat !== 'all') +
    Number(invitationStyle !== 'all') +
    Number(invitationLanguage !== 'all') +
    Number(minimumPrice !== '') +
    Number(maximumPrice !== '') +
    Number(gamingStyle !== 'all') +
    Number(gamingType !== 'all')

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

        <div className="mt-6 flex flex-wrap gap-2" role="group" aria-label="Product category tabs">
          {categoryTabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              aria-pressed={activeCategory === tab.id}
              onClick={() => changeCategory(tab.id)}
              className={`min-h-10 rounded-full border px-4 py-2 text-sm font-medium transition ${
                activeCategory === tab.id
                  ? 'border-blue-600 bg-blue-600 text-white'
                  : 'border-[var(--border)] bg-[var(--card)] text-[var(--foreground)] hover:border-blue-500/50'
              }`}
            >
              {tab.name}
            </button>
          ))}
        </div>

        {activeCategory === 'invitations' && (
          <div className="mt-5 rounded-xl border border-amber-500/30 bg-amber-500/[0.06] p-4 text-sm leading-6 text-[var(--foreground)]">
            <strong>Digital Product Only.</strong>{' '}
            {INVITATION_DIGITAL_NOTICE.replace(/^Digital Product Only\.\s*/, '')}
            {' '}Samples are previews; the finished invitation is personalized and delivered electronically.
          </div>
        )}

      </div>

      {activeCategory === 'career' && categoryDetails?.subcategories?.length > 0 && (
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

      {activeCategory === 'invitations' && (
        <fieldset className="mb-6 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 sm:p-5">
          <legend className="px-2 text-sm font-semibold">Invitation filters</legend>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <label className="text-xs font-medium">
              Occasion
              <select value={subcategory} onChange={(event) => setSubcategory(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm">
                <option value="all">All occasions</option>
                {categoryDetails?.subcategories?.map((option) => (
                  <option key={option.id} value={option.id}>{option.name}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium">
              Format
              <select value={invitationFormat} onChange={(event) => setInvitationFormat(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm">
                <option value="all">Static or animated</option>
                <option value="static">Static invitation</option>
                <option value="animated">Animated video invitation</option>
              </select>
            </label>
            <label className="text-xs font-medium">
              Design style
              <select value={invitationStyle} onChange={(event) => setInvitationStyle(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm">
                <option value="all">All available styles</option>
                {availableInvitationStyles.map((style) => (
                  <option key={style.id} value={style.id}>{style.name}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium">
              Supported language
              <select value={invitationLanguage} onChange={(event) => setInvitationLanguage(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm">
                <option value="all">All languages</option>
                {INVITATION_LANGUAGES.map((language) => (
                  <option key={language.id} value={language.id}>{language.name}</option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="text-xs font-medium">
                Min ₹
                <input type="number" min="0" max="10000" value={minimumPrice} onChange={(event) => setMinimumPrice(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm" />
              </label>
              <label className="text-xs font-medium">
                Max ₹
                <input type="number" min="0" max="10000" value={maximumPrice} onChange={(event) => setMaximumPrice(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm" />
              </label>
            </div>
          </div>
        </fieldset>
      )}

      {activeCategory === 'gaming' && (
        <fieldset className="mb-6 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 sm:p-5">
          <legend className="px-2 text-sm font-semibold">Gaming Asset filters</legend>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <label className="text-xs font-medium">
              Product type
              <select value={gamingType} onChange={(event) => setGamingType(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm">
                <option value="all">All thumbnail types</option>
                <option value="thumbnail">Gaming Thumbnail</option>
                <option value="thumbnail-photo">With Customer Photo</option>
                <option value="youtube-thumbnail">YouTube Gaming Thumbnail</option>
                <option value="live-stream-thumbnail">Live Stream Thumbnail</option>
                <option value="shorts-reels-thumbnail">Shorts & Reels</option>
              </select>
            </label>
            <label className="text-xs font-medium">
              Design style
              <select value={gamingStyle} onChange={(event) => setGamingStyle(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm">
                <option value="all">All styles</option>
                {GAMING_STYLES.map((style) => (
                  <option key={style.id} value={style.id}>{style.name}</option>
                ))}
              </select>
            </label>
            <label className="text-xs font-medium">
              Minimum price
              <input type="number" min="49" max="59" value={minimumPrice} onChange={(event) => setMinimumPrice(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm" />
            </label>
            <label className="text-xs font-medium">
              Maximum price
              <input type="number" min="49" max="59" value={maximumPrice} onChange={(event) => setMaximumPrice(event.target.value)} className="mt-1.5 h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 text-sm" />
            </label>
          </div>
        </fieldset>
      )}

      {/* Search, sort and filter controls */}
      <StoreFilters
        search={search}
        category={activeCategory}
        type={type}
        sort={sort}
        subcategory={subcategory}
        countryCode={countryCode}
        customFilterCount={customFilterCount}
        resultCount={isInitialAllView ? featuredProducts.length : filteredProducts.length}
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

        ) : activeCategory !== 'all' && categoryProducts.length === 0 ? (

          <div className="rounded-3xl border border-[var(--border)] bg-blue-500/[0.03] px-6 py-16 text-center">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-blue-500/10 text-blue-500">
              <PackageOpen size={38} strokeWidth={1.5} />
            </div>
            <h3 className="mt-6 text-2xl font-bold">Coming Soon</h3>
            <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-[var(--muted)]">
              {categoryDetails?.name || 'This collection'} is being prepared. Explore currently available products in the meantime.
            </p>
            <button type="button" onClick={resetFilters} className="mt-6 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700">
              Explore available products
            </button>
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

            {displayedProducts.map((product) => (
              <div key={`${product.id || product.slug}-${product.categoryId}`} className="min-w-0">
                <StoreProductCard
                  product={product}
                  countryCode={countryCode}
                  preselectRole={product.categoryId === 'career' ? preselectRole : null}
                />
                {isInitialAllView && (
                  <button
                    type="button"
                    onClick={() => changeCategory(product.categoryId)}
                    className="mt-3 min-h-11 w-full rounded-xl border border-[var(--border)] px-4 py-3 text-sm font-semibold transition hover:border-blue-500/50 hover:bg-blue-500/5"
                  >
                    Explore {getStoreCategory(product.categoryId)?.name || 'Category'}
                  </button>
                )}
              </div>
            ))}

          </div>

        )}

      </div>

      {!loading && !error && !isInitialAllView && filteredProducts.length > visibleProducts.length && (
        <div className="mt-8 text-center">
          <p className="mb-3 text-sm text-[var(--muted)]">
            Showing {visibleProducts.length} of {filteredProducts.length} products
          </p>
          <button
            type="button"
            onClick={() => setVisibleCount((count) => count + 8)}
            className="min-h-11 rounded-xl border border-[var(--border)] px-5 py-3 text-sm font-semibold text-[var(--foreground)] transition hover:border-blue-500/50 hover:bg-blue-500/5"
          >
            Load more products
          </button>
        </div>
      )}

    </section>
  )
}
