import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { Heart, MessageCircle, ShoppingCart } from 'lucide-react'

import { useStore } from '../../context/StoreContext'
import StoreCustomerInputs from './StoreCustomerInputs'
import { getStoreProductCover } from '../../data/storeProductImages'
import {
  getPublishedPackages,
  isPackagePurchasable,
  RESUME_MARKETS
} from '../../data/storeProducts'
import {
  CAREER_EXPERIENCE_BANDS,
  CAREER_LINKEDIN_OPTIONS,
  CAREER_SERVICE_IDS,
  getCareerConfigurationPricing
} from '../../data/careerServices'
import {
  getExperienceLevelsForResumeType,
  getIndustriesForSector,
  getResumeTypeForExperienceLevel,
  RESUME_EMPLOYMENT_SECTORS,
  RESUME_EXPERIENCE_LEVELS,
  RESUME_JOB_ROLES,
  RESUME_TYPES
} from '../../data/resumeConfiguration'
import { formatStorePaise } from '../../lib/storePricing'
import {
  createStoreCartEntry,
  getStoreEntryKey,
  normalizeStoreCustomerRequirements
} from '../../lib/storeCartEntries'

function readEditConfiguration(params) {
  const raw = params.get('serviceConfig')
  if (!raw) return {}
  try {
    const parsed = JSON.parse(raw)
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? parsed
      : {}
  } catch {
    return {}
  }
}

function Field({ label, children }) {
  return (
    <label className="block text-sm font-medium">
      {label}
      {children}
    </label>
  )
}

function inputClass() {
  return 'mt-2 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm'
}

export default function CareerProductConfigurator({ product }) {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const {
    addToCart,
    updateCartEntry,
    toggleWishlist,
    isInCart,
    isInWishlist,
    cart,
    getCartDocumentFileRecord
  } = useStore()
  const cartItemId = searchParams.get('edit') === '1'
    ? searchParams.get('cartItemId')
    : null
  const originalEntry = cart.find((entry) =>
    entry.cartItemId === cartItemId && entry.productSlug === product.slug
  ) || null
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
  const initialConfig = useMemo(() => originalEntry
    ? {
        ...originalEntry.configuration,
        countryCode: originalEntry.countryCode,
        packageId: originalEntry.packageId,
        resumeTypeId: originalEntry.resumeTypeId,
        sectorId: originalEntry.sectorId,
        industryId: originalEntry.industryId,
        jobRoleId: originalEntry.jobRoleId,
        experienceLevelId: originalEntry.experienceLevelId,
        targetRole: originalEntry.configuration?.targetRole ||
          originalEntry.otherJobRole ||
          ''
      }
    : readEditConfiguration(searchParams),
  [searchParams, originalEntry])
  const [countryCode, setCountryCode] = useState(
    () => searchParams.get('country') || initialConfig.countryCode || null
  )
  const [packageId, setPackageId] = useState(
    () => searchParams.get('package') || initialConfig.packageId || null
  )
  const [resumeTypeId, setResumeTypeId] = useState(
    () => searchParams.get('resumeTypeId') || initialConfig.resumeTypeId || null
  )
  const [sectorId, setSectorId] = useState(
    () => searchParams.get('sector') || initialConfig.sectorId || null
  )
  const [industryId, setIndustryId] = useState(
    () => searchParams.get('industry') || initialConfig.industryId || null
  )
  const [jobRoleId, setJobRoleId] = useState(
    () => searchParams.get('roleId') || initialConfig.jobRoleId || null
  )
  const [targetRole, setTargetRole] = useState(
    () => initialConfig.targetRole || ''
  )
  const [experienceLevelId, setExperienceLevelId] = useState(
    () => searchParams.get('experience') || initialConfig.experienceLevelId || null
  )
  const [experienceBandId, setExperienceBandId] = useState(
    () => initialConfig.experienceBandId || null
  )
  const [linkedinServiceOption, setLinkedinServiceOption] = useState(
    () => initialConfig.linkedinServiceOption || 'optimization'
  )
  const [serviceId, setServiceId] = useState(
    () => initialConfig.serviceId || null
  )
  const [sourceCountryCode, setSourceCountryCode] = useState(
    () => initialConfig.sourceCountryCode || null
  )
  const [targetCountryCode, setTargetCountryCode] = useState(
    () => initialConfig.targetCountryCode || null
  )
  const [deliverySpeed, setDeliverySpeed] = useState(
    () => initialConfig.deliverySpeed || 'standard'
  )
  const [profileUrl, setProfileUrl] = useState('')
  const [feedback, setFeedback] = useState(null)

  const productType = product.careerServiceType
  const isCompletePackage = productType === 'complete'
  const isLinkedIn = productType === 'linkedin'
  const isUpdateService = productType === 'updates'
  const selectedPackage = packageId
    ? product.packages.find((item) => item.id === packageId) || null
    : null
  const packageOptions = isUpdateService
    ? getPublishedPackages(product)
    : getPublishedPackages(product, countryCode)
  const filteredPackages = packageOptions.filter((option) => {
    if (isCompletePackage && resumeTypeId && option.resumeTypeId !== resumeTypeId) return false
    if (isLinkedIn) {
      if (option.linkedinServiceOption !== linkedinServiceOption) return false
      if (
        option.linkedinServiceOption === 'complete-setup' &&
        resumeTypeId &&
        option.resumeTypeId !== resumeTypeId
      ) return false
    }
    if (isUpdateService && serviceId && option.serviceId !== serviceId) return false
    return true
  })

  const configuration = {
    resumeTypeId,
    sectorId,
    industryId,
    jobRoleId,
    otherJobRole: industryId === 'other' ? targetRole.trim() : '',
    experienceLevelId,
    addOnIds: [],
    configuration: {
      careerServiceType: productType,
      experienceBandId,
      linkedinServiceOption,
      serviceId,
      sourceCountryCode,
      targetCountryCode,
      targetRole: targetRole.trim(),
      deliverySpeed
    }
  }
  const pricing = getCareerConfigurationPricing(product, {
    ...configuration,
    countryCode,
    packageId
  })
  const canPurchase = Boolean(
    pricing && isPackagePurchasable(selectedPackage)
  )
  const inCart = canPurchase && isInCart(
    product.slug,
    selectedPackage.id,
    countryCode,
    configuration
  )
  const inWishlist = isInWishlist(
    product.slug,
    packageId,
    countryCode,
    configuration
  )
  const otherCustomerDocuments = cart
    .filter((entry) => entry.cartItemId !== originalEntry?.cartItemId)
    .flatMap((entry) => entry.customerDocuments || [])

  function choosePackage(option) {
    setPackageId(option.id)
    if (isLinkedIn) {
      setLinkedinServiceOption(option.linkedinServiceOption)
      if (option.resumeTypeId) setResumeTypeId(option.resumeTypeId)
    }
    if (isUpdateService) setServiceId(option.serviceId)
  }

  function saveConfiguration() {
    const customerData = {
      customerRequirements,
      customerDocuments,
      filesById: documentFiles
    }
    const result = originalEntry
      ? updateCartEntry(originalEntry, product, packageId, countryCode, configuration, customerData)
      : addToCart(product, packageId, countryCode, configuration, customerData)
    setFeedback(result)
    return result
  }

  function handleAddToCart() {
    const result = saveConfiguration()
    if (result.success && originalEntry) navigate('/store/cart')
  }

  function handleBuyNow() {
    if (inCart && !originalEntry) {
      const checkoutEntry = createStoreCartEntry(
        product,
        packageId,
        countryCode,
        configuration,
        pricing?.id
      )
      navigate('/store/checkout', {
        state: {
          checkoutScope: 'single',
          checkoutEntryKey: getStoreEntryKey(checkoutEntry)
        }
      })
      return
    }
    const result = saveConfiguration()
    if (result.success) {
      const checkoutEntry = createStoreCartEntry(
        product,
        packageId,
        countryCode,
        configuration,
        pricing?.id
      )
      navigate('/store/checkout', {
        state: {
          checkoutScope: 'single',
          checkoutEntryKey: getStoreEntryKey(checkoutEntry)
        }
      })
    }
  }

  function handleWishlist() {
    const result = toggleWishlist(product, packageId, countryCode, configuration)
    setFeedback(result)
  }

  const enquiryParams = new URLSearchParams({
    service: product.name,
    country: RESUME_MARKETS.find((item) => item.id === countryCode)?.name || '',
    package: selectedPackage?.name || '',
    serviceOption: linkedinServiceOption,
    experience: RESUME_EXPERIENCE_LEVELS.find((item) => item.id === experienceLevelId)?.name || '',
    selectedService: selectedPackage?.name || ''
  })

  return (
    <main className="mx-auto grid max-w-7xl items-start gap-6 px-4 pb-20 pt-8 sm:px-6 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:px-8">
      <aside className="space-y-5 lg:sticky lg:top-28">
        <div className="overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--card)]">
          <img
            src={getStoreProductCover(product)}
            alt=""
            loading="lazy"
            decoding="async"
            width={1200}
            height={900}
            className="aspect-[4/3] w-full object-contain"
          />
        </div>
        <section className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-blue-500">
            Career &amp; Resume Services
          </p>
          <h1 className="mt-2 text-3xl font-bold">{product.name}</h1>
          <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
            {product.description}
          </p>
          {selectedPackage?.features?.length > 0 && (
            <ul className="mt-4 space-y-2 text-sm text-[var(--muted)]">
              {selectedPackage.features.map((feature) => (
                <li key={feature}>• {feature}</li>
              ))}
            </ul>
          )}
        </section>
      </aside>

      <section className="space-y-4">
        {(isCompletePackage || isLinkedIn) && (
          <>
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
              <h2 className="text-base font-bold">Target job market</h2>
              <div className="mt-3 grid grid-cols-3 gap-2">
                {RESUME_MARKETS.map((market) => (
                  <button
                    key={market.id}
                    type="button"
                    aria-pressed={countryCode === market.id}
                    onClick={() => {
                      setCountryCode(market.id)
                      setPackageId(null)
                    }}
                    className={`rounded-xl border px-3 py-3 text-sm font-semibold ${
                      countryCode === market.id
                        ? 'border-blue-500 bg-blue-500/10'
                        : 'border-[var(--border)]'
                    }`}
                  >
                    {market.name}
                  </button>
                ))}
              </div>
            </section>
          </>
        )}

        {isLinkedIn && (
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
            <h2 className="text-base font-bold">LinkedIn service</h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {CAREER_LINKEDIN_OPTIONS.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={linkedinServiceOption === option.id}
                  onClick={() => {
                    setLinkedinServiceOption(option.id)
                    setPackageId(null)
                  }}
                  className={`rounded-xl border p-3 text-left text-sm font-semibold ${
                    linkedinServiceOption === option.id
                      ? 'border-blue-500 bg-blue-500/10'
                      : 'border-[var(--border)]'
                  }`}
                >
                  {option.name}
                </button>
              ))}
            </div>
            {linkedinServiceOption === 'optimization' ? (
              <Field label="Existing profile URL (not saved)">
                <input
                  type="url"
                  value={profileUrl}
                  onChange={(event) => setProfileUrl(event.target.value)}
                  placeholder="https://www.linkedin.com/in/..."
                  autoComplete="url"
                  className={inputClass()}
                />
                <span className="mt-2 block text-xs text-[var(--muted)]">
                  This field stays in this page only and is not saved to Cart or Wishlist.
                </span>
              </Field>
            ) : (
              <div className="mt-4">
                <p className="text-sm font-semibold">Profile setup for</p>
                <div className="mt-2 flex gap-2">
                  {RESUME_TYPES.map((type) => (
                    <button
                      key={type.id}
                      type="button"
                      aria-pressed={resumeTypeId === type.id}
                      onClick={() => {
                        setResumeTypeId(type.id)
                        setPackageId(null)
                      }}
                      className={`rounded-xl border px-4 py-2 text-sm ${
                        resumeTypeId === type.id ? 'border-blue-500 bg-blue-500/10' : 'border-[var(--border)]'
                      }`}
                    >
                      {type.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </section>
        )}

        {isCompletePackage && (
          <>
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
              <h2 className="text-base font-bold">Resume profile</h2>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Resume type">
                  <select
                    value={resumeTypeId || ''}
                    onChange={(event) => {
                      setResumeTypeId(event.target.value || null)
                      setExperienceLevelId(null)
                      setPackageId(null)
                    }}
                    className={inputClass()}
                  >
                    <option value="">Choose type</option>
                    {RESUME_TYPES.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
                  </select>
                </Field>
                <Field label="Experience">
                  <select
                    value={experienceLevelId || ''}
                    disabled={!resumeTypeId}
                    onChange={(event) => setExperienceLevelId(event.target.value || null)}
                    className={inputClass()}
                  >
                    <option value="">Choose experience</option>
                    {getExperienceLevelsForResumeType(resumeTypeId).map((level) => (
                      <option key={level.id} value={level.id}>{level.name}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Employment sector">
                  <select
                    value={sectorId || ''}
                    onChange={(event) => {
                      setSectorId(event.target.value || null)
                      setIndustryId(null)
                      setJobRoleId(null)
                    }}
                    className={inputClass()}
                  >
                    <option value="">Choose sector</option>
                    {RESUME_EMPLOYMENT_SECTORS.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </Field>
                <Field label="Industry">
                  <select
                    value={industryId || ''}
                    disabled={!sectorId}
                    onChange={(event) => {
                      setIndustryId(event.target.value || null)
                      setJobRoleId(null)
                    }}
                    className={inputClass()}
                  >
                    <option value="">Choose industry</option>
                    {getIndustriesForSector(sectorId).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </Field>
                <Field label="Target job role">
                  {industryId === 'other' ? (
                    <input
                      value={targetRole}
                      onChange={(event) => setTargetRole(event.target.value)}
                      className={inputClass()}
                      placeholder="Enter target role"
                    />
                  ) : (
                    <select
                      value={jobRoleId || ''}
                      disabled={!industryId}
                      onChange={(event) => setJobRoleId(event.target.value || null)}
                      className={inputClass()}
                    >
                      <option value="">Choose job role</option>
                      {RESUME_JOB_ROLES.filter((item) => item.industryId === industryId).map((item) => (
                        <option key={item.id} value={item.id}>{item.name}</option>
                      ))}
                    </select>
                  )}
                </Field>
              </div>
              {['career-change', 'career-restart'].includes(experienceLevelId) && (
                <Field label="Applicable professional experience band">
                  <select
                    value={experienceBandId || ''}
                    onChange={(event) => setExperienceBandId(event.target.value || null)}
                    className={inputClass()}
                  >
                    <option value="">Choose applicable band</option>
                    {CAREER_EXPERIENCE_BANDS.map((band) => (
                      <option key={band.id} value={band.id}>{band.name}</option>
                    ))}
                  </select>
                </Field>
              )}
            </section>
            <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
              <h2 className="text-base font-bold">LinkedIn profile service</h2>
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {CAREER_LINKEDIN_OPTIONS.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={linkedinServiceOption === option.id}
                    onClick={() => setLinkedinServiceOption(option.id)}
                    className={`rounded-xl border p-3 text-left text-sm font-semibold ${
                      linkedinServiceOption === option.id ? 'border-blue-500 bg-blue-500/10' : 'border-[var(--border)]'
                    }`}
                  >
                    {option.name}
                  </button>
                ))}
              </div>
            </section>
          </>
        )}

        {isUpdateService && (
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
            <h2 className="text-base font-bold">Choose a fixed-price service</h2>
            <div className="mt-3 grid gap-2">
              {packageOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={serviceId === option.serviceId}
                  onClick={() => {
                    setServiceId(option.serviceId)
                    setPackageId(option.id)
                  }}
                  className={`flex justify-between gap-3 rounded-xl border p-3 text-left text-sm ${
                    serviceId === option.serviceId ? 'border-blue-500 bg-blue-500/10' : 'border-[var(--border)]'
                  }`}
                >
                  <span>{option.name}</span>
                  <span className="font-bold">{formatStorePaise(option.price * 100)}</span>
                </button>
              ))}
            </div>
            {serviceId?.startsWith('job-role-change-') && (
              <Field label="New target job role">
                <input
                  value={targetRole}
                  onChange={(event) => setTargetRole(event.target.value)}
                  className={inputClass()}
                  placeholder="Enter the target role"
                />
              </Field>
            )}
            {serviceId === 'resume-country-conversion' && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {[['Current resume country', sourceCountryCode, setSourceCountryCode], ['Target resume country', targetCountryCode, setTargetCountryCode]].map(([label, value, setter]) => (
                  <Field key={label} label={label}>
                    <select
                      value={value || ''}
                      onChange={(event) => setter(event.target.value || null)}
                      className={inputClass()}
                    >
                      <option value="">Choose country</option>
                      {RESUME_MARKETS.map((market) => <option key={market.id} value={market.id}>{market.name}</option>)}
                    </select>
                  </Field>
                ))}
              </div>
            )}
          </section>
        )}

        {countryCode && (isCompletePackage || isLinkedIn) && (
          <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
            <h2 className="text-base font-bold">Choose a package</h2>
            <div className="mt-3 grid gap-2">
              {filteredPackages.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={packageId === option.id}
                  onClick={() => choosePackage(option)}
                  className={`flex justify-between gap-3 rounded-xl border p-3 text-left text-sm ${
                    packageId === option.id ? 'border-blue-500 bg-blue-500/10' : 'border-[var(--border)]'
                  }`}
                >
                  <span>{option.name}</span>
                  <span className="font-bold">{formatStorePaise(option.price * 100)}</span>
                </button>
              ))}
            </div>
          </section>
        )}

        <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5">
          <h2 className="text-base font-bold">Delivery</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {[
              ['standard', 'Standard delivery'],
              ['priority', 'Priority delivery · +₹99']
            ].map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={deliverySpeed === value}
                onClick={() => setDeliverySpeed(value)}
                className={`rounded-xl border px-4 py-3 text-sm ${
                  deliverySpeed === value ? 'border-blue-500 bg-blue-500/10' : 'border-[var(--border)]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </section>

        <StoreCustomerInputs
          productId={product.id}
          serviceName={product.name}
          customerRequirements={customerRequirements}
          customerDocuments={customerDocuments}
          filesById={documentFiles}
          otherDocumentCount={otherCustomerDocuments.length}
          duplicateDocuments={otherCustomerDocuments}
          onRequirementsChange={setCustomerRequirements}
          onDocumentsChange={(documents, files) => {
            setCustomerDocuments(documents)
            setDocumentFiles(files)
          }}
        />

        <section className="rounded-2xl border border-blue-500/20 bg-blue-500/[0.04] p-5">
          <h2 className="text-base font-bold">Configuration price</h2>
          {pricing ? (
            <>
              <dl className="mt-4 space-y-2 text-sm">
                {pricing.lines.map((line) => (
                  <div key={line.label} className="flex justify-between gap-3">
                    <dt className="text-[var(--muted)]">{line.label}</dt>
                    <dd className="font-medium">
                      {line.included ? 'Included' : formatStorePaise(line.amountPaise)}
                    </dd>
                  </div>
                ))}
                <div className="flex justify-between border-t border-[var(--border)] pt-3 font-bold">
                  <dt>Total</dt>
                  <dd>{formatStorePaise(pricing.totalPaise)}</dd>
                </div>
              </dl>
              {pricing.isProvisional && (
                <p className="mt-3 text-xs text-amber-700 dark:text-amber-300">
                  Professional ATS and Premium pricing is provisional pending final approval.
                </p>
              )}
            </>
          ) : (
            <p className="mt-2 text-sm text-[var(--muted)]">
              Complete the required selections to calculate the configured price.
            </p>
          )}
          <div className="mt-5 grid grid-cols-[1fr_auto] gap-3">
            <button
              type="button"
              disabled={!canPurchase}
              onClick={inCart && !originalEntry ? () => navigate('/store/cart') : handleAddToCart}
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 text-sm font-semibold text-white disabled:opacity-50"
            >
              <ShoppingCart size={17} />
              {inCart && !originalEntry
                ? 'View Cart'
                : originalEntry
                  ? 'Save changes'
                  : 'Add to Cart'}
            </button>
            <button
              type="button"
              aria-pressed={inWishlist}
              onClick={handleWishlist}
              className="grid min-w-12 place-items-center rounded-xl border border-[var(--border)] text-rose-500"
            >
              <Heart size={19} fill={inWishlist ? 'currentColor' : 'none'} />
            </button>
          </div>
          <button
            type="button"
            disabled={!canPurchase}
            onClick={handleBuyNow}
            className="mt-3 w-full rounded-xl border border-blue-500/30 px-4 py-3 text-sm font-semibold text-blue-600 disabled:opacity-50"
          >
            Continue with selected configuration
          </button>
          <Link
            to={`/contact?${enquiryParams.toString()}`}
            className="mt-4 flex items-center justify-center gap-2 text-sm font-semibold text-blue-500"
          >
            <MessageCircle size={16} />
            Discuss requirements
          </Link>
          {!canPurchase && (
            <p className="mt-3 text-center text-xs text-[var(--muted)]">
              Complete all required selections to add a priced configuration to your cart.
            </p>
          )}
          {feedback && (
            <p role={feedback.success ? 'status' : 'alert'} className="mt-3 text-sm">
              {feedback.message}
            </p>
          )}
          {profileUrl && (
            <span className="sr-only">Existing profile URL provided for this page session.</span>
          )}
        </section>
      </section>
    </main>
  )
}
