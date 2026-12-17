
import { useEffect, useState } from 'react'
import { Link, useParams, useNavigate, useSearchParams } from 'react-router-dom'
import { useStore } from '../context/StoreContext'
import {
  ArrowLeft,
  ArrowRight,
  ShoppingCart,
  Heart,
  Download,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Package,
  ImageOff,
  MessageCircle
} from 'lucide-react'

import StoreProductCard from '../components/StoreProductCard'
import ResumeServiceConfigurator from '../components/store/ResumeServiceConfigurator'
import GenericMarketplaceConfigurator from '../components/store/GenericMarketplaceConfigurator'
import CareerProductConfigurator from '../components/store/CareerProductConfigurator'
import StoreCustomerInputs from '../components/store/StoreCustomerInputs'
import DigitalInvitationProductDetails from '../components/store/DigitalInvitationProductDetails'
import GamingAssetConfigurator from '../components/store/GamingAssetConfigurator'
import ApprovedReviews from '../components/ApprovedReviews'
import {
  getStoreProductCover,
  getStoreProductCoverAlternates
} from '../data/storeProductImages'

import {
  storeProducts,
  getStoreProduct,
  getStoreCategory,
  getStoreProducts,
  getPublishedPackage,
  getPublishedPackages,
  getProductStartingPackage,
  isPackagePurchasable,
  RESUME_MARKETS,
  PRODUCT_TYPES,
  PRODUCT_TYPE_LABELS
} from '../data/storeProducts'
import {
  formatStorePaise,
  getPriceBreakdown,
  STORE_TAX_ENABLED
} from '../lib/storePricing'
import {
  RESUME_EMPLOYMENT_SECTORS,
  RESUME_INDUSTRIES,
  RESUME_JOB_ROLES,
  RESUME_EXPERIENCE_LEVELS,
  RESUME_ADD_ONS,
  RESUME_TYPES,
  getIndustriesForSector,
  getRolesForIndustry,
  getResumeTypeForExperienceLevel
} from '../data/resumeConfiguration'
import { getCareerConfigurationPricing } from '../data/careerServices'
import {
  createStoreCartEntry,
  getStoreEntryKey,
  normalizeStoreCustomerRequirements
} from '../lib/storeCartEntries'

function getOriginalCartEntry(searchParams, productSlug, cart) {
  if (searchParams.get('edit') !== '1') return null
  const cartItemId = searchParams.get('cartItemId')
  return cart.find((entry) =>
    entry.cartItemId === cartItemId && entry.productSlug === productSlug
  ) || null
}

function ProductDetails({ product, products }) {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()

  const {
    addToCart,
    updateCartEntry,
    cart,
    getCartDocumentFileRecord,
    toggleWishlist,
    isInCart,
    isInWishlist
  } = useStore()

  const [feedback, setFeedback] = useState(null)
  const originalEntry = getOriginalCartEntry(searchParams, product.slug, cart)
  const [customerRequirements, setCustomerRequirements] = useState(() =>
    normalizeStoreCustomerRequirements(originalEntry?.customerRequirements)
  )
  const [customerDocuments, setCustomerDocuments] = useState(() =>
    originalEntry?.customerDocuments || []
  )
  const [documentFiles, setDocumentFiles] = useState(() => new Map(
    (originalEntry?.customerDocuments || [])
      .map((document) => [
        document.clientUploadId,
        getCartDocumentFileRecord(document.clientUploadId)
      ])
      .filter(([, record]) => record)
  ))

  const [selectedResumeType, setSelectedResumeType] = useState(null)
  const [selectedCountry, setSelectedCountry] = useState(null)
  const [selectedPackageId, setSelectedPackageId] = useState(null)
  const [selectedSector, setSelectedSector] = useState(null)
  const [selectedIndustry, setSelectedIndustry] = useState(null)
  const [selectedRole, setSelectedRole] = useState(() => {
    const roleName = searchParams.get('role')
    if (originalEntry?.jobRoleId) return originalEntry.jobRoleId
    return roleName
      ? RESUME_JOB_ROLES.find(
          (role) => role.name.toLowerCase() === roleName.toLowerCase()
        )?.id || null
      : null
  })
  const [otherRole, setOtherRole] = useState('')
  const [selectedExperience, setSelectedExperience] = useState(null)
  const [selectedAddOns, setSelectedAddOns] = useState([])
  const [experienceBandId, setExperienceBandId] = useState(null)
  const [additionalJobRole, setAdditionalJobRole] = useState('')
  const [additionalCountryCode, setAdditionalCountryCode] = useState(null)
  const [deliverySpeed, setDeliverySpeed] = useState('standard')
  const [roleSearch, setRoleSearch] = useState('')
  const [selectedImage, setSelectedImage] = useState(0)
  const [failedImages, setFailedImages] = useState([])

  useEffect(() => {
    if (!selectedRole) return
    const role = RESUME_JOB_ROLES.find((item) => item.id === selectedRole)
    if (!role) return
    const industry = RESUME_INDUSTRIES.find((item) => item.id === role.industryId)
    if (industry) {
      setSelectedIndustry(industry.id)
      setSelectedSector(industry.sectorId)
    }
  }, [selectedRole])

  useEffect(() => {
    const configuration = originalEntry?.configuration || {}
    const experienceLevelId = originalEntry
      ? originalEntry.experienceLevelId
      : searchParams.get('experience') || null
    if (
      !originalEntry &&
      searchParams.get('edit') !== '1' &&
      !searchParams.has('resumeTypeId')
    ) return
    const inferredResumeTypeId =
      getResumeTypeForExperienceLevel(experienceLevelId)
    const requestedResumeTypeId = originalEntry
      ? originalEntry.resumeTypeId
      : searchParams.get('resumeTypeId')
    const validRequestedResumeTypeId = RESUME_TYPES.some(
      (resumeType) => resumeType.id === requestedResumeTypeId
    )
      ? requestedResumeTypeId
      : null
    const resumeTypeId = inferredResumeTypeId || validRequestedResumeTypeId

    setSelectedResumeType(resumeTypeId)
    setSelectedCountry(originalEntry?.countryCode || searchParams.get('country') || null)
    setSelectedPackageId(originalEntry?.packageId || searchParams.get('package') || null)
    setSelectedSector(originalEntry?.sectorId || searchParams.get('sector') || null)
    setSelectedIndustry(originalEntry?.industryId || searchParams.get('industry') || null)
    setSelectedRole(originalEntry?.jobRoleId || searchParams.get('roleId') || null)
    setOtherRole(originalEntry?.otherJobRole || searchParams.get('otherRole') || '')
    setSelectedExperience(
      resumeTypeId === inferredResumeTypeId ? experienceLevelId : null
    )
    setSelectedAddOns(
      originalEntry?.addOnIds || (searchParams.get('addOns') || '').split(',').filter(Boolean)
    )
    setExperienceBandId(configuration.experienceBandId || searchParams.get('experienceBand') || null)
    setAdditionalJobRole(configuration.additionalJobRole || searchParams.get('additionalRole') || '')
    setAdditionalCountryCode(configuration.additionalCountryCode || searchParams.get('additionalCountry') || null)
    setDeliverySpeed(configuration.deliverySpeed || searchParams.get('deliverySpeed') || 'standard')
  }, [searchParams, originalEntry])

  const selectedPackage = selectedPackageId
    ? getPublishedPackage(
        product,
        selectedPackageId,
        selectedCountry
      )
    : null
  const packageOptions = selectedCountry
    ? getPublishedPackages(product, selectedCountry)
      .filter((option) => !selectedResumeType || option.resumeTypeId === selectedResumeType)
    : getPublishedPackages(product)
      .filter((option) => !selectedResumeType || option.resumeTypeId === selectedResumeType)
  const startingPackage = getProductStartingPackage(
    product,
    selectedCountry
  )
  const pricePackage = selectedPackage || startingPackage
  const priceBreakdown = pricePackage
    ? getPriceBreakdown(pricePackage)
    : null
  const priceCountryName = RESUME_MARKETS.find(
    (market) => market.id === pricePackage?.countryCode
  )?.name
  const currentConfiguration = product.categoryId === 'career' ? {
    resumeTypeId: selectedResumeType,
    sectorId: selectedSector,
    industryId: selectedIndustry,
    jobRoleId: selectedRole,
    otherJobRole: otherRole.trim() || null,
    experienceLevelId: selectedExperience,
    addOnIds: selectedAddOns,
    configuration: {
      experienceBandId,
      additionalJobRole,
      additionalCountryCode,
      deliverySpeed
    }
  } : {}
  const resumeConfiguration = {
    ...currentConfiguration,
    countryCode: selectedCountry,
    packageId: selectedPackage?.id
  }
  const resumePricing = product.categoryId === 'career'
    ? getCareerConfigurationPricing(product, resumeConfiguration)
    : null
  const configurationComplete = Boolean(
    selectedResumeType &&
    getResumeTypeForExperienceLevel(selectedExperience) === selectedResumeType &&
    selectedCountry &&
    selectedSector &&
    selectedIndustry &&
    (selectedRole || otherRole.trim()) &&
    selectedExperience &&
    selectedPackage &&
    (!['career-change', 'career-restart'].includes(selectedExperience) || experienceBandId) &&
    (!selectedAddOns.includes('additional-job-role-fresher') &&
      !selectedAddOns.includes('additional-job-role-professional') || additionalJobRole.trim()) &&
    (!selectedAddOns.includes('additional-country-version') ||
      (additionalCountryCode && additionalCountryCode !== selectedCountry))
  )
  const canPurchase = isPackagePurchasable(selectedPackage)
    && (
      product.categoryId !== 'career'
      || Boolean(configurationComplete && resumePricing)
    )
  const inCart = canPurchase
    ? isInCart(
        product.slug,
        selectedPackage.id,
        selectedCountry,
        currentConfiguration
      )
    : false
  const inWishlist = isInWishlist(
    product.slug,
    selectedPackage?.id,
    selectedCountry,
    currentConfiguration
  )
  const editedCartEntryKey = originalEntry
    ? getStoreEntryKey(originalEntry)
    : null
  const otherCustomerDocuments = cart
    .filter((entry) => getStoreEntryKey(entry) !== editedCartEntryKey)
    .flatMap((entry) => entry.customerDocuments || [])

  function handleAddToCart() {
    const currentEntry = getOriginalCartEntry(searchParams, product.slug, cart)
    const customerData = {
      customerRequirements,
      customerDocuments,
      filesById: documentFiles
    }
    const result = currentEntry
      ? updateCartEntry(currentEntry, product, selectedPackage?.id, selectedCountry, currentConfiguration, customerData)
      : addToCart(product, selectedPackage?.id, selectedCountry, currentConfiguration, customerData)
    setFeedback(result)
    if (result.success && currentEntry) navigate('/store/cart')
  }

  function handleBuyNow() {
    const currentEntry = getOriginalCartEntry(searchParams, product.slug, cart)
    const customerData = {
      customerRequirements,
      customerDocuments,
      filesById: documentFiles
    }
    if (inCart && !currentEntry) {
      const checkoutEntry = createStoreCartEntry(
        product,
        selectedPackage?.id,
        selectedCountry,
        currentConfiguration,
        resumePricing?.id
      )
      navigate('/store/checkout', {
        state: {
          checkoutScope: 'single',
          checkoutEntryKey: getStoreEntryKey(checkoutEntry)
        }
      })
      return
    }
    const result = currentEntry
      ? updateCartEntry(currentEntry, product, selectedPackage?.id, selectedCountry, currentConfiguration, customerData)
      : addToCart(product, selectedPackage?.id, selectedCountry, currentConfiguration, customerData)

    if (result.success) {
      const checkoutEntry = createStoreCartEntry(
        product,
        selectedPackage?.id,
        selectedCountry,
        currentConfiguration,
        resumePricing?.id
      )
      navigate('/store/checkout', {
        state: {
          checkoutScope: 'single',
          checkoutEntryKey: getStoreEntryKey(checkoutEntry)
        }
      })
    } else {
      setFeedback(result)
    }
  }

  function handleWishlist() {
    const result = toggleWishlist(
      product,
      selectedPackage?.id,
      selectedCountry,
      currentConfiguration
    )
    setFeedback(result)
  }

  const category = getStoreCategory(product.categoryId)

  const isDigital =
    product.type === PRODUCT_TYPES.DIGITAL

  const images = [...new Set([
    getStoreProductCover(product),
    product.image,
    ...getStoreProductCoverAlternates(product),
    ...(Array.isArray(product.images) ? product.images : []),
    category?.image
  ].filter(Boolean))]

  const currentImage = images[selectedImage]

  const hasDiscount = Boolean(priceBreakdown?.hasDiscount)
  const discount = hasDiscount
    ? Math.round(
        (priceBreakdown.discountPaise /
          priceBreakdown.basePaise) * 100
      )
    : 0

  const included = Array.isArray(selectedPackage?.features)
    ? selectedPackage.features
    : Array.isArray(product.included)
      ? product.included
      : []

  const requirements = Array.isArray(selectedPackage?.requirements)
    ? selectedPackage.requirements
    : Array.isArray(product.requirements)
      ? product.requirements
      : []

  const fileFormats = Array.isArray(selectedPackage?.fileFormats)
    ? selectedPackage.fileFormats
    : Array.isArray(product.fileFormats)
      ? product.fileFormats
      : []

  const specifications = Array.isArray(product.specifications)
    ? product.specifications
    : []

  const relatedProducts = getStoreProducts({
    products,
    category: product.categoryId
  })
    .filter((item) => item.slug !== product.slug)
    .slice(0, 4)

  if (
    product.categoryId === 'career' &&
    product.careerServiceType !== 'resume'
  ) {
    return (
      <>
        <CareerProductConfigurator product={product} />
        <ApprovedReviews
          title={`${product.name} customer reviews`}
          variant="product"
          productId={product.id}
        />
      </>
    )
  }

  if (product.categoryId === 'career') {
    return (
      <>
        <ResumeServiceConfigurator
          product={product}
        countries={RESUME_MARKETS}
        selectedResumeType={selectedResumeType}
        setSelectedResumeType={setSelectedResumeType}
        selectedCountry={selectedCountry}
        setSelectedCountry={setSelectedCountry}
        selectedSector={selectedSector}
        setSelectedSector={setSelectedSector}
        selectedIndustry={selectedIndustry}
        setSelectedIndustry={setSelectedIndustry}
        selectedRole={selectedRole}
        setSelectedRole={setSelectedRole}
        otherRole={otherRole}
        setOtherRole={setOtherRole}
        selectedExperience={selectedExperience}
        setSelectedExperience={setSelectedExperience}
        selectedPackage={selectedPackage}
        selectedPackageId={selectedPackageId}
        setSelectedPackageId={setSelectedPackageId}
        packageOptions={packageOptions}
        selectedAddOns={selectedAddOns}
        setSelectedAddOns={setSelectedAddOns}
        experienceBandId={experienceBandId}
        setExperienceBandId={setExperienceBandId}
        additionalJobRole={additionalJobRole}
        setAdditionalJobRole={setAdditionalJobRole}
        additionalCountryCode={additionalCountryCode}
        setAdditionalCountryCode={setAdditionalCountryCode}
        deliverySpeed={deliverySpeed}
        setDeliverySpeed={setDeliverySpeed}
        resumePricing={resumePricing}
        configurationComplete={configurationComplete}
        startingPriceBreakdown={priceBreakdown}
        canPurchase={canPurchase}
        inCart={inCart}
        inWishlist={inWishlist}
        editingCartItem={Boolean(originalEntry)}
        customerRequirements={customerRequirements}
        customerDocuments={customerDocuments}
        documentFiles={documentFiles}
        otherDocumentCount={otherCustomerDocuments.length}
        duplicateDocuments={otherCustomerDocuments}
        onCustomerRequirementsChange={setCustomerRequirements}
        onCustomerDocumentsChange={(documents, files) => {
          setCustomerDocuments(documents)
          setDocumentFiles(files)
        }}
        getCartDocumentFileRecord={getCartDocumentFileRecord}
        onViewCart={() => navigate('/store/cart')}
        onAddToCart={handleAddToCart}
        onBuyNow={handleBuyNow}
        onWishlist={handleWishlist}
        feedback={feedback}
          setFeedback={setFeedback}
        />
        <ApprovedReviews
          title={`${product.name} customer reviews`}
          variant="product"
          productId={product.id}
        />
      </>
    )
  }

  if (product.categoryId !== 'career') {
    return (
      <GenericMarketplaceConfigurator
        product={product}
        category={category}
        selectedPackage={selectedPackage}
        inWishlist={inWishlist}
        feedback={feedback}
        onWishlist={(configuration) => {
          const result = toggleWishlist(
            product,
            null,
            null,
            {
              ...currentConfiguration,
              configuration
            }
          )
          setFeedback(result)
        }}
      />
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 pb-20 pt-6 sm:px-6 lg:px-8">

      {/* Breadcrumb */}
      <nav
        aria-label="Breadcrumb"
        className="mb-8 flex flex-wrap items-center gap-2 text-xs text-[var(--foreground)] opacity-70"
      >
        <Link to="/" className="hover:text-blue-500">
          Home
        </Link>

        <span>/</span>

        <Link to="/store" className="hover:text-blue-500">
          Store
        </Link>

        <span>/</span>

        <span>{category?.name}</span>

        <span>/</span>

        <span aria-current="page">{product.name}</span>
      </nav>

      {/* Main product section */}
      <section className="grid items-start gap-8 lg:grid-cols-2 lg:gap-12">

        {/* Product gallery */}
        <div>

          <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden rounded-3xl border border-[var(--foreground)]/10 bg-blue-500/5">

            {currentImage &&
              !failedImages.includes(currentImage) ? (
              <img
                src={currentImage}
                alt={product.name}
                loading="lazy"
                decoding="async"
                width={1200}
                height={900}
                onError={() =>
                  setFailedImages((previous) => [
                    ...previous,
                    currentImage
                  ])
                }
                className="h-full w-full object-contain"
              />
            ) : (
              <ImageOff
                size={60}
                className="text-blue-500/40"
              />
            )}

            {hasDiscount && (
              <span className="absolute right-4 top-4 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-semibold text-white">
                {discount}% OFF
              </span>
            )}

          </div>

          {/* Gallery thumbnails */}
          {images.length > 1 && (
            <div className="mt-4 flex gap-3 overflow-x-auto pb-2">

              {images.map((image, index) => (
                <button
                  key={image}
                  type="button"
                  aria-label={`View product image ${index + 1}`}
                  aria-pressed={selectedImage === index}
                  onClick={() => setSelectedImage(index)}
                  className={`h-20 w-24 shrink-0 overflow-hidden rounded-xl border-2 transition ${
                    selectedImage === index
                      ? 'border-blue-500'
                      : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  {failedImages.includes(image) ? (
                    <div className="flex h-full items-center justify-center bg-blue-500/5">
                      <ImageOff size={22} />
                    </div>
                  ) : (
                    <img
                      src={image}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      width={240}
                      height={180}
                      onError={() =>
                        setFailedImages((previous) => [
                          ...previous,
                          image
                        ])
                      }
                      className="h-full w-full object-contain object-center"
                    />
                  )}
                </button>
              ))}

            </div>
          )}

        </div>

        {/* Product information */}
        <div>

          <div className="flex flex-wrap items-center gap-2">

            <span className="inline-flex items-center gap-2 rounded-full bg-blue-500/10 px-4 py-2 text-xs font-semibold text-blue-500">

              {isDigital ? (
                <Download size={15} />
              ) : (
                <Package size={15} />
              )}

              {PRODUCT_TYPE_LABELS[product.type]}

            </span>

            {product.featured && (
              <span className="rounded-full border border-blue-500/20 px-4 py-2 text-xs font-semibold text-blue-500">
                Featured
              </span>
            )}

          </div>

          <p className="mt-5 text-xs font-semibold uppercase tracking-widest text-blue-500">
            {category?.name}
          </p>

          <h1 className="mt-3 text-3xl font-bold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
            {product.name}
          </h1>

          <p className="mt-5 text-base leading-relaxed opacity-70">
            {product.shortDescription || product.description}
          </p>

          {product.countryOptions?.length > 0 && (
            <section className="mt-7" aria-labelledby="resume-country-title">
              <h2
                id="resume-country-title"
                className="text-sm font-semibold"
              >
                Choose your target job market
              </h2>
              <div className="mt-3 grid grid-cols-1 gap-3 min-[480px]:grid-cols-3">
                {product.countryOptions.map((countryId) => {
                  const market = RESUME_MARKETS.find(
                    (item) => item.id === countryId
                  )

                  if (!market) return null

                  return (
                    <button
                      key={market.id}
                      type="button"
                      aria-pressed={selectedCountry === market.id}
                      onClick={() => {
                        setSelectedCountry(market.id)
                        setSelectedPackageId(null)
                        setSelectedSector(null)
                        setSelectedIndustry(null)
                        setSelectedRole(null)
                        setOtherRole('')
                        setSelectedExperience(null)
                        setSelectedAddOns([])
                      }}
                      className={`flex min-h-14 items-center gap-3 rounded-xl border px-4 py-3 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${
                        selectedCountry === market.id
                          ? 'border-blue-500 bg-blue-500/10'
                          : 'border-[var(--border)] bg-[var(--card)] hover:border-blue-500/50'
                      }`}
                    >
                      <span className="text-2xl" aria-hidden="true">
                        {market.flag}
                      </span>
                      <span className="text-sm font-semibold">
                        {market.name}
                      </span>
                    </button>
                  )
                })}
              </div>
            </section>
          )}

          {selectedCountry && (
            <section className="mt-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4">
              <h2 className="text-sm font-semibold">
                {RESUME_MARKETS.find(
                  (market) => market.id === selectedCountry
                )?.name} resume format
              </h2>
              <dl className="mt-3 grid gap-2 text-xs leading-relaxed text-[var(--muted)] sm:grid-cols-2">
                <div>
                  <dt className="font-semibold text-[var(--foreground)]">
                    Page size
                  </dt>
                  <dd>
                    {RESUME_MARKETS.find(
                      (market) => market.id === selectedCountry
                    )?.pageSize}
                  </dd>
                </div>
                <div>
                  <dt className="font-semibold text-[var(--foreground)]">
                    Photo preference
                  </dt>
                  <dd>
                    {RESUME_MARKETS.find(
                      (market) => market.id === selectedCountry
                    )?.photoPreference}
                  </dd>
                </div>
                <div className="sm:col-span-2">
                  <dt className="font-semibold text-[var(--foreground)]">
                    Document structure
                  </dt>
                  <dd>
                    {RESUME_MARKETS.find(
                      (market) => market.id === selectedCountry
                    )?.structure}
                  </dd>
                </div>
              </dl>
            </section>
          )}

          {product.categoryId === 'career' && (
            <section className="mt-6 space-y-5" aria-label="Resume configuration">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold">Configure your resume</h2>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSector(null)
                    setSelectedIndustry(null)
                    setSelectedRole(null)
                    setOtherRole('')
                    setSelectedExperience(null)
                    setSelectedPackageId(null)
                    setSelectedAddOns([])
                    setRoleSearch('')
                  }}
                  className="text-xs font-semibold text-blue-500"
                >
                  Reset configuration
                </button>
              </div>

              <fieldset>
                <legend className="text-sm font-semibold">Employment sector</legend>
                <div className="mt-3 grid grid-cols-1 gap-2 min-[480px]:grid-cols-2">
                  {RESUME_EMPLOYMENT_SECTORS.map((sector) => (
                    <button
                      key={sector.id}
                      type="button"
                      aria-pressed={selectedSector === sector.id}
                      onClick={() => {
                        setSelectedSector(sector.id)
                        setSelectedIndustry(null)
                        setSelectedRole(null)
                        setRoleSearch('')
                      }}
                      className={`rounded-xl border px-3 py-3 text-left text-xs font-medium transition ${
                        selectedSector === sector.id
                          ? 'border-blue-500 bg-blue-500/10 text-blue-500'
                          : 'border-[var(--border)] bg-[var(--card)] hover:border-blue-500/50'
                      }`}
                    >
                      {sector.name}
                    </button>
                  ))}
                </div>
              </fieldset>

              {selectedSector && (
                <fieldset>
                  <legend className="text-sm font-semibold">Industry</legend>
                  <select
                    value={selectedIndustry || ''}
                    onChange={(event) => {
                      setSelectedIndustry(event.target.value || null)
                      setSelectedRole(null)
                      setRoleSearch('')
                    }}
                    className="mt-3 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3 text-sm"
                  >
                    <option value="">Choose an industry</option>
                    {getIndustriesForSector(selectedSector).map((industry) => (
                      <option key={industry.id} value={industry.id}>
                        {industry.name}
                      </option>
                    ))}
                  </select>
                </fieldset>
              )}

              {selectedIndustry && (
                <fieldset>
                  <legend className="text-sm font-semibold">Target job role</legend>
                  {getRolesForIndustry(selectedIndustry).length > 6 && (
                    <input
                      type="search"
                      value={roleSearch}
                      onChange={(event) => setRoleSearch(event.target.value)}
                      placeholder="Search job roles"
                      className="mt-3 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3 text-sm"
                    />
                  )}
                  <div className="mt-3 max-h-52 space-y-2 overflow-y-auto pr-1">
                    {getRolesForIndustry(selectedIndustry)
                      .filter((role) =>
                        role.name.toLowerCase().includes(roleSearch.toLowerCase())
                      )
                      .map((role) => (
                        <button
                          key={role.id}
                          type="button"
                          aria-pressed={selectedRole === role.id}
                          onClick={() => setSelectedRole(role.id)}
                          className={`w-full rounded-xl border px-4 py-3 text-left text-sm transition ${
                            selectedRole === role.id
                              ? 'border-blue-500 bg-blue-500/10 font-semibold text-blue-500'
                              : 'border-[var(--border)] bg-[var(--card)] hover:border-blue-500/50'
                          }`}
                        >
                          {role.name}
                        </button>
                      ))}
                    {selectedIndustry === 'other' && (
                      <div>
                        <label className="text-xs font-medium" htmlFor="other-role">
                          Other profession
                        </label>
                        <input
                          id="other-role"
                          value={otherRole}
                          onChange={(event) => setOtherRole(event.target.value)}
                          placeholder="Enter your profession"
                          className="mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3 text-sm"
                        />
                      </div>
                    )}
                  </div>
                </fieldset>
              )}

              {(selectedRole || otherRole.trim()) && (
                <fieldset>
                  <legend className="text-sm font-semibold">Experience level</legend>
                  <select
                    value={selectedExperience || ''}
                    onChange={(event) => setSelectedExperience(event.target.value || null)}
                    className="mt-3 w-full rounded-xl border border-[var(--border)] bg-[var(--card)] px-4 py-3 text-sm"
                  >
                    <option value="">Choose experience level</option>
                    {RESUME_EXPERIENCE_LEVELS.map((level) => (
                      <option key={level.id} value={level.id}>
                        {level.name}
                      </option>
                    ))}
                  </select>
                </fieldset>
              )}

              {RESUME_ADD_ONS.filter((addOn) => addOn.status === 'published').length > 0 && (
                <fieldset>
                  <legend className="text-sm font-semibold">Optional add-ons</legend>
                  <div className="mt-3 grid gap-2">
                    {RESUME_ADD_ONS.filter((addOn) => addOn.status === 'published').map((addOn) => (
                      <label key={addOn.id} className="flex items-center gap-3 rounded-xl border border-[var(--border)] p-3 text-sm">
                        <input
                          type="checkbox"
                          checked={selectedAddOns.includes(addOn.id)}
                          onChange={(event) =>
                            setSelectedAddOns((previous) =>
                              event.target.checked
                                ? [...previous, addOn.id]
                                : previous.filter((id) => id !== addOn.id)
                            )
                          }
                        />
                        {addOn.name}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
            </section>
          )}

          {(selectedCountry || !product.countryOptions?.length) && (
            <fieldset className="mt-6">
              <legend className="text-sm font-semibold">
                Select a package
              </legend>
              <div className="mt-3 grid gap-3">
                {packageOptions.map((packageOption) => {
                  const packagePrice = getPriceBreakdown(packageOption)

                  return (
                    <button
                      key={packageOption.id}
                      type="button"
                      aria-pressed={selectedPackageId === packageOption.id}
                      onClick={() =>
                        setSelectedPackageId(packageOption.id)
                      }
                      className={`flex flex-col gap-2 rounded-xl border p-4 text-left transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 sm:flex-row sm:items-center sm:justify-between ${
                        selectedPackageId === packageOption.id
                          ? 'border-blue-500 bg-blue-500/10'
                          : 'border-[var(--border)] bg-[var(--card)] hover:border-blue-500/50'
                      }`}
                    >
                      <span>
                        <span className="block font-semibold">
                          {packageOption.name}
                        </span>
                        {packageOption.features?.length > 0 && (
                          <span className="mt-1 block text-xs text-[var(--muted)]">
                            {packageOption.features.join(' · ')}
                          </span>
                        )}
                      </span>
                      <span className="font-semibold">
                        {formatStorePaise(packagePrice.subtotalPaise)}
                      </span>
                    </button>
                  )
                })}
              </div>
              {selectedCountry && packageOptions.length === 0 && (
                <p className="mt-3 rounded-xl bg-[var(--surface)] p-4 text-sm leading-relaxed text-[var(--muted)]">
                  No approved package is available for this market yet.
                  Contact us to enquire; no order can be placed for an
                  unpublished option.
                </p>
              )}
            </fieldset>
          )}

          {/* Package pricing */}
          <div className="mt-7 border-y border-[var(--foreground)]/10 py-6">

            {priceBreakdown && (
              <p className="mb-2 text-sm opacity-60">
                {selectedPackage
                  ? selectedPackage.name
                  : `Starting from${priceCountryName ? ` · ${priceCountryName}` : ''}`}
              </p>
            )}

            <div className="flex flex-wrap items-baseline gap-3">

              <span className="text-4xl font-bold tracking-tight">
                {priceBreakdown
                  ? formatStorePaise(priceBreakdown.subtotalPaise)
                  : 'Contact for pricing'}
              </span>

              {hasDiscount && (
                <span className="text-lg line-through opacity-50">
                  {formatStorePaise(priceBreakdown.basePaise)}
                </span>
              )}

            </div>

            {STORE_TAX_ENABLED && priceBreakdown && (
              <p className="mt-2 text-xs opacity-60">
                Tax: {formatStorePaise(priceBreakdown.taxPaise)} · Total:{' '}
                {formatStorePaise(priceBreakdown.totalPaise)}
              </p>
            )}

            <p className="mt-2 text-xs opacity-60">
              {selectedPackage
                ? 'Checkout and payment collection are not enabled.'
                : 'Select a published package to view its price and add it to your cart.'}
            </p>

          </div>

          {/* Delivery information */}
          {(selectedPackage?.deliveryDuration || product.deliveryTime) && (
            <div className="mt-5 flex items-center gap-3 rounded-xl border border-blue-500/15 bg-blue-500/5 p-4">

              <Clock size={22} className="text-blue-500" />

              <div>
                <p className="text-xs opacity-60">
                  Estimated delivery
                </p>

                <p className="mt-1 text-sm font-semibold">
                  {selectedPackage?.deliveryDuration || product.deliveryTime}
                </p>
              </div>

            </div>
          )}

          {/* Purchase controls */}
          <div className="mt-7 space-y-3">

            <div className="grid grid-cols-[1fr_auto] gap-3">
              <button
                type="button"
                disabled={!canPurchase}
                onClick={
                  inCart
                    ? () => navigate('/store/cart')
                    : handleAddToCart
                }
                className={`flex min-h-14 items-center justify-center gap-2 rounded-xl px-6 py-4 text-sm font-semibold text-white transition disabled:cursor-not-allowed disabled:opacity-50 ${
                  inCart
                    ? 'bg-emerald-600 hover:bg-emerald-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {inCart ? (
                  <CheckCircle2 size={19} />
                ) : (
                  <ShoppingCart size={19} />
                )}
                {inCart ? 'View Cart' : 'Add to Cart'}
              </button>

              <button
                type="button"
                aria-label={
                  inWishlist
                    ? 'Remove from wishlist'
                    : 'Add to wishlist'
                }
                aria-pressed={inWishlist}
                onClick={handleWishlist}
                className={`min-w-14 rounded-xl border px-5 transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${
                  inWishlist
                    ? 'border-red-500/30 bg-red-500/10 text-red-500'
                    : 'border-[var(--foreground)]/15 hover:border-red-500/40 hover:text-red-500'
                }`}
              >
                <Heart
                  size={21}
                  fill={inWishlist ? 'currentColor' : 'none'}
                />
              </button>
            </div>

            <button
              type="button"
              disabled={!canPurchase}
              onClick={handleBuyNow}
              className="w-full rounded-xl border border-blue-500/30 px-6 py-4 text-sm font-semibold text-blue-500 transition hover:bg-blue-500/10 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Buy Now
            </button>

            {isDigital && (
              <p className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-xs leading-relaxed text-[var(--muted)]">
                Digital product/service. Non-refundable after successful delivery, subject to applicable law.{' '}
                <Link
                  to="/no-refund-cancellation-policy"
                  className="font-semibold text-blue-500 underline underline-offset-2"
                >
                  Read policy
                </Link>
              </p>
            )}

            {!canPurchase && (
              <p className="text-center text-xs text-[var(--muted)]">
                {selectedPackage
                  ? 'This option is not currently purchasable. Contact us for pricing or availability.'
                  : 'Choose an available package before adding it to your cart.'}
              </p>
            )}

            {!isDigital && (
              <Link
                to="/contact"
                className="flex items-center justify-center gap-2 rounded-xl border border-[var(--border)] px-6 py-3.5 text-sm font-semibold transition hover:border-blue-500/40 hover:text-blue-500"
              >
                <MessageCircle size={18} />
                Discuss requirements
              </Link>
            )}

            {feedback && (
              <div
                role="status"
                aria-live="polite"
                className={`flex items-center justify-between gap-3 rounded-xl border p-4 text-sm ${
                  feedback.success
                    ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-600'
                    : 'border-red-500/20 bg-red-500/10 text-red-500'
                }`}
              >
                <span>{feedback.message}</span>

                <button
                  type="button"
                  aria-label="Dismiss notification"
                  onClick={() => setFeedback(null)}
                  className="text-xs font-semibold"
                >
                  Dismiss
                </button>
              </div>
            )}

          </div>

          {/* Product assurance */}
          <div className="mt-6 flex items-center gap-3 rounded-xl bg-blue-500/5 p-4">

            <ShieldCheck
              size={25}
              className="shrink-0 text-blue-500"
            />

            <p className="text-xs leading-relaxed opacity-70">
              Tech in Air provides digital resources and
              personalized technology services.
              Review the product details before ordering.
            </p>

          </div>

        </div>

      </section>

      {/* Detailed product information */}
      <section className="mt-12 grid gap-6 lg:grid-cols-[1.3fr_0.7fr]">

        <div className="space-y-6">

          <article className="rounded-2xl border border-[var(--foreground)]/10 p-6 sm:p-8">

            <h2 className="text-xl font-bold">
              About this product
            </h2>

            <p className="mt-4 whitespace-pre-line text-sm leading-8 opacity-75">
              {product.description ||
                product.shortDescription ||
                'Detailed information is coming soon.'}
            </p>

          </article>

          {included.length > 0 && (
            <article className="rounded-2xl border border-[var(--foreground)]/10 p-6 sm:p-8">

              <h2 className="text-xl font-bold">
                What's included
              </h2>

              <ul className="mt-5 space-y-4">

                {included.map((item, index) => (
                  <li
                    key={index}
                    className="flex items-start gap-3 text-sm"
                  >
                    <CheckCircle2
                      size={19}
                      className="mt-0.5 shrink-0 text-blue-500"
                    />

                    <span className="leading-relaxed">
                      {item}
                    </span>
                  </li>
                ))}

              </ul>

            </article>
          )}

        </div>

        <div className="space-y-6">

          {specifications.length > 0 && (
            <article className="rounded-2xl border border-[var(--foreground)]/10 p-6">

              <h2 className="text-lg font-bold">
                Specifications
              </h2>

              <dl className="mt-5 divide-y divide-[var(--foreground)]/10">

                {specifications.map((item, index) => (
                  <div
                    key={index}
                    className="flex justify-between gap-4 py-3 text-sm"
                  >
                    <dt className="opacity-60">
                      {item.label}
                    </dt>

                    <dd className="text-right font-medium">
                      {item.value}
                    </dd>
                  </div>
                ))}

              </dl>

            </article>
          )}

          {(selectedPackage || product.type === PRODUCT_TYPES.CUSTOM) && (
            <article className="rounded-2xl border border-[var(--foreground)]/10 p-6">
              <h2 className="text-lg font-bold">
                Delivery & revisions
              </h2>
              <dl className="mt-4 space-y-3 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-[var(--muted)]">Delivery</dt>
                  <dd className="text-right font-medium">
                    {selectedPackage?.deliveryDuration ||
                      'To be confirmed'}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-[var(--muted)]">Revisions</dt>
                  <dd className="text-right font-medium">
                    {selectedPackage?.revisions ?? 'To be confirmed'}
                  </dd>
                </div>
              </dl>
            </article>
          )}

          {(fileFormats.length > 0 || isDigital) && (
            <article className="rounded-2xl border border-[var(--foreground)]/10 p-6">
              <h2 className="text-lg font-bold">File formats</h2>
              <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">
                {fileFormats.length > 0
                  ? fileFormats.join(', ')
                  : 'Formats have not been published yet.'}
              </p>
            </article>
          )}

          {(requirements.length > 0 ||
            product.type === PRODUCT_TYPES.CUSTOM) && (
            <article className="rounded-2xl border border-[var(--foreground)]/10 p-6">
              <h2 className="text-lg font-bold">
                Customer requirements
              </h2>
              {requirements.length > 0 ? (
                <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-[var(--muted)]">
                  {requirements.map((item, index) => (
                    <li key={`${item}-${index}`}>{item}</li>
                  ))}
                </ul>
              ) : (
                <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">
                  Discuss the scope with us before ordering. Do not send
                  confidential documents until an appropriate submission
                  channel has been confirmed.
                </p>
              )}
            </article>
          )}

          <article className="rounded-2xl border border-[var(--foreground)]/10 p-6">
            <h2 className="text-lg font-bold">
              Usage & licensing
            </h2>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-[var(--muted)]">
              {product.usageLicense ||
                product.license ||
                'Usage and licensing terms have not been published yet.'}
            </p>
          </article>

          <article className="rounded-2xl border border-blue-500/20 bg-blue-500/5 p-6">

            <h2 className="text-lg font-bold">
              Need help?
            </h2>

            <p className="mt-3 text-sm leading-relaxed opacity-70">
              Contact Tech in Air if you have questions
              about this product or service.
            </p>

            <Link
              to="/contact"
              className="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-blue-500"
            >
              Contact Support
              <ArrowRight size={16} />
            </Link>

          </article>

        </div>

      </section>

      <ApprovedReviews
        title={`${product.name} customer reviews`}
        variant="product"
        productId={product.id}
      />

      {/* Related products */}
      {relatedProducts.length > 0 && (
        <section className="mt-16">

          <h2 className="text-2xl font-bold">
            Related products
          </h2>

          <p className="mt-2 text-sm opacity-60">
            Explore more products from this category.
          </p>

          <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">

            {relatedProducts.map((item) => (
              <StoreProductCard
                key={item.id || item.slug}
                product={item}
              />
            ))}

          </div>

        </section>
      )}

    </div>
  )
}

export default function StoreProductDetails() {
  const { slug } = useParams()

  const product = getStoreProduct(slug, storeProducts)

  if (!product) {
    return (
      <section className="mx-auto max-w-3xl px-6 py-24 text-center">

        <div className="mx-auto flex h-24 w-24 items-center justify-center rounded-3xl bg-blue-500/10 text-blue-500">
          <Package size={44} strokeWidth={1.4} />
        </div>

        <h1 className="mt-6 text-3xl font-bold">
          Product not found
        </h1>

        <p className="mx-auto mt-4 max-w-md text-sm leading-relaxed opacity-70">
          This product may be unavailable, unpublished
          or no longer part of our catalogue.
        </p>

        <Link
          to="/store"
          className="mt-7 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700"
        >
          <ArrowLeft size={17} />
          Back to Store
        </Link>

      </section>
    )
  }

  if (product.categoryId === 'invitations') {
    return <DigitalInvitationProductDetails product={product} />
  }

  if (
    (product.categoryId === 'gaming' ||
      product.id === 'creator-youtube-thumbnail') &&
    product.status === 'active'
  ) {
    return <GamingAssetConfigurator product={product} />
  }

  return (
    <ProductDetails
      key={product.slug}
      product={product}
      products={storeProducts}
    />
  )
}
