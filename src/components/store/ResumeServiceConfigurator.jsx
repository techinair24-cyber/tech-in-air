import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowRight,
  Briefcase,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Cog,
  GraduationCap,
  Heart,
  HeartPulse,
  ImageOff,
  Laptop,
  MessageCircle,
  Palette,
  Search,
  ShoppingCart,
  Users
} from 'lucide-react'

import {
  RESUME_EMPLOYMENT_SECTORS,
  RESUME_EXPERIENCE_LEVELS,
  RESUME_TYPES,
  getExperienceLevelsForResumeType,
  resetResumeTypeDependentSelections,
  getIndustriesForSector,
  getRolesForIndustry
} from '../../data/resumeConfiguration'
import { getStoreProductCover } from '../../data/storeProductImages'
import { formatStorePaise, getPriceBreakdown } from '../../lib/storePricing'
import {
  CAREER_ADD_ONS,
  CAREER_EXPERIENCE_BANDS,
  getCareerConfigurationPricing
} from '../../data/careerServices'
import StoreCustomerInputs from './StoreCustomerInputs'

const sectorIcons = {
  'it-technology': Laptop,
  'non-it': Briefcase,
  'core-engineering': Cog,
  'healthcare-life-sciences': HeartPulse,
  'business-management': Users,
  'creative-media': Palette,
  'education-research': GraduationCap,
  'other-professional-services': ClipboardList
}

function SelectionSection({ number, title, children }) {
  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 sm:p-5">
      <div className="mb-4 flex items-center gap-3">
        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-blue-500/10 text-xs font-bold text-blue-500">
          {number}
        </span>
        <h2 className="text-sm font-bold sm:text-base">{title}</h2>
      </div>
      {children}
    </section>
  )
}

export default function ResumeServiceConfigurator({
  product,
  countries,
  selectedResumeType,
  setSelectedResumeType,
  selectedCountry,
  setSelectedCountry,
  selectedSector,
  setSelectedSector,
  selectedIndustry,
  setSelectedIndustry,
  selectedRole,
  setSelectedRole,
  otherRole,
  setOtherRole,
  selectedExperience,
  setSelectedExperience,
  selectedPackage,
  selectedPackageId,
  setSelectedPackageId,
  packageOptions,
  selectedAddOns,
  setSelectedAddOns,
  experienceBandId,
  setExperienceBandId,
  additionalJobRole,
  setAdditionalJobRole,
  additionalCountryCode,
  setAdditionalCountryCode,
  deliverySpeed,
  setDeliverySpeed,
  resumePricing,
  configurationComplete,
  startingPriceBreakdown,
  canPurchase,
  inCart,
  inWishlist,
  editingCartItem,
  customerRequirements,
  customerDocuments,
  documentFiles,
  otherDocumentCount,
  duplicateDocuments,
  onCustomerRequirementsChange,
  onCustomerDocumentsChange,
  onViewCart,
  onAddToCart,
  onBuyNow,
  onWishlist,
  feedback,
  setFeedback
}) {
  const [roleOpen, setRoleOpen] = useState(false)
  const [roleSearch, setRoleSearch] = useState('')
  const [highlightedRole, setHighlightedRole] = useState(-1)
  const [selectedImage, setSelectedImage] = useState(0)
  const [failedImages, setFailedImages] = useState([])
  const roleInputRef = useRef(null)

  const industries = selectedSector
    ? getIndustriesForSector(selectedSector)
    : []
  const roles = selectedIndustry
    ? getRolesForIndustry(selectedIndustry)
    : []
  const filteredRoles = useMemo(() => {
    const query = roleSearch.trim().toLowerCase()
    return roles.filter((role) => role.name.toLowerCase().includes(query))
  }, [roles, roleSearch])
  const selectedRoleDetails = roles.find((role) => role.id === selectedRole)
  const availableExperienceLevels =
    getExperienceLevelsForResumeType(selectedResumeType)
  const experienceGroups = [...new Set(
    availableExperienceLevels.map((level) => level.groupId)
  )].map((groupId) => ({
    id: groupId,
    name: availableExperienceLevels.find((level) => level.groupId === groupId).groupName,
    levels: availableExperienceLevels.filter((level) => level.groupId === groupId)
  }))
  const images = [...new Set([
    getStoreProductCover(product),
    product.image,
    ...(Array.isArray(product.images) ? product.images : [])
  ].filter(Boolean))]
  const currentImage = images[selectedImage]
  const selectedResumeTypeDetails = RESUME_TYPES.find(
    (resumeType) => resumeType.id === selectedResumeType
  )
  const selectedMarket = countries.find((country) => country.id === selectedCountry)
  const selectedSectorDetails = RESUME_EMPLOYMENT_SECTORS.find(
    (sector) => sector.id === selectedSector
  )
  const selectedIndustryDetails = industries.find(
    (industry) => industry.id === selectedIndustry
  )
  const selectedExperienceDetails = RESUME_EXPERIENCE_LEVELS.find(
    (level) => level.id === selectedExperience
  )
  const selectedAddOnDetails = selectedAddOns
    .map((id) => CAREER_ADD_ONS.find((addon) => addon.id === id)?.name)
    .filter(Boolean)
  const enquiryParams = new URLSearchParams({
    service: 'resume',
    resumeType: selectedResumeTypeDetails?.name || '',
    country: selectedMarket?.name || '',
    sector: selectedSectorDetails?.name || '',
    industry: selectedIndustryDetails?.name || '',
    jobRole: selectedRoleDetails?.name || otherRole.trim(),
    experience: selectedExperienceDetails?.name || '',
    package: selectedPackage?.name || '',
    addOns: selectedAddOnDetails.join(', ')
  })

  function chooseRole(role) {
    setSelectedRole(role.id)
    setRoleSearch(role.name)
    setHighlightedRole(0)
    setRoleOpen(false)
  }

  function handleRoleKeyDown(event) {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setRoleOpen(true)
      setHighlightedRole((index) =>
        filteredRoles.length ? Math.min(index + 1, filteredRoles.length - 1) : -1
      )
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setRoleOpen(true)
      setHighlightedRole((index) =>
        filteredRoles.length
          ? index < 0 ? filteredRoles.length - 1 : Math.max(index - 1, 0)
          : -1
      )
    } else if (event.key === 'Enter' && roleOpen && filteredRoles[Math.max(highlightedRole, 0)]) {
      event.preventDefault()
      chooseRole(filteredRoles[Math.max(highlightedRole, 0)])
    } else if (event.key === 'Escape') {
      setRoleOpen(false)
      setRoleSearch(selectedRoleDetails?.name || '')
    }
  }

  function resetConfiguration() {
    setSelectedResumeType(null)
    setSelectedCountry(null)
    setSelectedSector(null)
    setSelectedIndustry(null)
    setSelectedRole(null)
    setOtherRole('')
    setSelectedExperience(null)
    setSelectedPackageId(null)
    setSelectedAddOns([])
    setExperienceBandId(null)
    setAdditionalJobRole('')
    setAdditionalCountryCode(null)
    setDeliverySpeed('standard')
    setRoleSearch('')
    setRoleOpen(false)
  }

  const resumePriceBreakdown = resumePricing
    ? getPriceBreakdown(resumePricing)
    : null
  const price = configurationComplete && resumePriceBreakdown
    ? formatStorePaise(resumePriceBreakdown.subtotalPaise)
    : configurationComplete
      ? 'Contact for pricing'
      : startingPriceBreakdown?.subtotalPaise !== null &&
          startingPriceBreakdown?.subtotalPaise !== undefined
        ? `From ${formatStorePaise(startingPriceBreakdown.subtotalPaise)}`
        : 'Contact for pricing'

  return (
    <div className="mx-auto max-w-7xl px-4 pb-20 pt-6 sm:px-6 lg:px-8">
      <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap items-center gap-2 text-xs text-[var(--muted)]">
        <Link to="/" className="transition hover:text-blue-500">Home</Link>
        <span aria-hidden="true">/</span>
        <Link to="/store" className="transition hover:text-blue-500">Store</Link>
        <span aria-hidden="true">/</span>
        <Link to="/store#store-categories" className="transition hover:text-blue-500">Career &amp; Resume Services</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page" className="font-medium text-[var(--foreground)]">{product.name}</span>
      </nav>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)] lg:gap-8">
        <aside className="space-y-5 lg:sticky lg:top-28">
          <div className="overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--card)] shadow-sm">
            <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-[var(--surface)]">
              {currentImage && !failedImages.includes(currentImage) ? (
                <img
                  src={currentImage}
                  alt={product.name}
                  loading="lazy"
                  decoding="async"
                  width={1200}
                  height={900}
                  onError={() => setFailedImages((previous) => [...previous, currentImage])}
                  className="h-full w-full object-contain object-center"
                />
              ) : (
                <ImageOff size={48} className="text-blue-500/45" />
              )}
              <span className="absolute left-4 top-4 rounded-full border border-[var(--border)] bg-[var(--card)]/90 px-3 py-1.5 text-xs font-semibold text-[var(--foreground)] shadow-sm">
                Resume service
              </span>
            </div>
            {images.length > 1 && (
              <div className="flex gap-2 overflow-x-auto p-3">
                {images.map((image, index) => (
                  <button
                    key={image}
                    type="button"
                    aria-label={`View preview ${index + 1}`}
                    aria-pressed={selectedImage === index}
                    onClick={() => setSelectedImage(index)}
                    className={`h-14 w-20 shrink-0 overflow-hidden rounded-lg border bg-[var(--surface)] ${
                      selectedImage === index ? 'border-blue-500' : 'border-[var(--border)]'
                    }`}
                  >
                    <img src={image} alt="" loading="lazy" decoding="async" className="h-full w-full object-contain" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <section className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-6">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-500">
              Resume preparation
            </p>
            <h1 className="mt-2 text-2xl font-bold leading-tight tracking-tight sm:text-3xl">
              {product.name}
            </h1>
            <p className="mt-3 text-sm leading-6 text-[var(--muted)]">
              {product.shortDescription}
            </p>
            <p className="mt-4 border-t border-[var(--border)] pt-4 text-sm leading-6 text-[var(--muted)]">
              Designed for students, internship applicants, freshers, experienced professionals, senior leaders, career changers and returners. Configure the target country, industry and role to discuss the right service scope.
            </p>
            <div className="mt-4 flex items-center justify-between gap-4 rounded-2xl bg-[var(--surface)] p-4">
              <div>
                <p className="text-xs font-medium text-[var(--muted)]">Starting price for eligible configurations</p>
                <p className="mt-1 text-lg font-bold">
                  {startingPriceBreakdown?.subtotalPaise !== null &&
                  startingPriceBreakdown?.subtotalPaise !== undefined
                    ? formatStorePaise(startingPriceBreakdown.subtotalPaise)
                    : 'Contact for pricing'}
                </p>
              </div>
              <span className="text-right text-xs leading-5 text-[var(--muted)]">
                Final price depends on an approved configuration
              </span>
            </div>
          </section>

          <section className="rounded-3xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-base font-bold">Configuration summary &amp; pricing</h2>
              <button
                type="button"
                onClick={resetConfiguration}
                className="text-xs font-semibold text-blue-500 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500"
              >
                Reset
              </button>
            </div>
            <dl className="mt-4 space-y-3 text-sm">
              {[
                ['Resume type', selectedResumeTypeDetails?.name],
                ['Target country', selectedMarket?.name],
                ['Sector', selectedSectorDetails?.name],
                ['Industry', selectedIndustryDetails?.name],
                ['Job role', selectedRoleDetails?.name || otherRole.trim()],
                ['Experience', selectedExperienceDetails?.name],
                ['Package', selectedPackage?.name],
                ['Add-ons', selectedAddOnDetails.join(', ')],
                ['Delivery', deliverySpeed === 'priority' ? 'Priority' : 'Standard']
              ].map(([label, value]) => (
                <div key={label} className="flex items-start justify-between gap-4 border-b border-[var(--border)] pb-2.5 last:border-0 last:pb-0">
                  <dt className="shrink-0 text-[var(--muted)]">{label}</dt>
                  <dd className="text-right font-medium">{value || <span className="text-[var(--muted)]">Not selected</span>}</dd>
                </div>
              ))}
              <div className="flex items-center justify-between gap-4 pt-1">
                <dt className="font-semibold">Applicable price</dt>
                <dd className={`text-right font-bold ${price === 'Contact for pricing' ? 'text-amber-600 dark:text-amber-300' : 'text-lg'}`}>
                  {price}
                </dd>
              </div>
            </dl>
            {selectedMarket && (
              <div className="mt-4 rounded-2xl bg-blue-500/[0.06] p-4">
                <p className="flex items-center gap-2 text-xs font-semibold">
                  <img src={selectedMarket.flag} alt="" className="h-4 w-6 rounded-sm object-cover" />
                  {selectedMarket.name} format notes
                </p>
                <p className="mt-2 text-xs leading-5 text-[var(--muted)]">
                  {selectedMarket.pageSize} {selectedMarket.photoPreference}
                </p>
              </div>
            )}
          </section>
        </aside>

        <div className="space-y-4">
          <SelectionSection number="1" title="Resume type">
            <div className="grid gap-3 sm:grid-cols-2">
              {RESUME_TYPES.map((resumeType) => {
                const isFresher = resumeType.id === 'fresher'
                const Icon = isFresher ? GraduationCap : Briefcase
                return (
                  <button
                    key={resumeType.id}
                    type="button"
                    aria-pressed={selectedResumeType === resumeType.id}
                    onClick={() => {
                      if (selectedResumeType === resumeType.id) return
                      const reset = resetResumeTypeDependentSelections(
                        resumeType.id
                      )
                      setSelectedResumeType(reset.resumeTypeId)
                      setSelectedExperience(reset.experienceLevelId)
                      setSelectedPackageId(reset.packageId)
                      setSelectedAddOns(reset.addOnIds)
                      setExperienceBandId(null)
                      setFeedback(null)
                    }}
                    className={`flex min-h-[112px] items-start gap-3 rounded-2xl border p-4 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${
                      selectedResumeType === resumeType.id
                        ? 'border-blue-500 bg-blue-500/[0.08] shadow-sm'
                        : 'border-[var(--border)] bg-[var(--surface)] hover:border-blue-500/50'
                    }`}
                  >
                    <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${
                      selectedResumeType === resumeType.id
                        ? 'bg-blue-500/15 text-blue-600 dark:text-blue-300'
                        : 'bg-[var(--card)] text-[var(--muted)]'
                    }`}>
                      <Icon size={20} />
                    </span>
                    <span>
                      <span className="block text-sm font-bold">{resumeType.name}</span>
                      <span className="mt-1 block text-xs leading-5 text-[var(--muted)]">
                        {resumeType.description}
                      </span>
                    </span>
                    {selectedResumeType === resumeType.id && (
                      <Check size={17} className="ml-auto shrink-0 text-blue-500" />
                    )}
                  </button>
                )
              })}
            </div>
          </SelectionSection>

          {selectedResumeType && (
          <SelectionSection number="2" title="Target country">
            <div className="grid grid-cols-1 gap-3 min-[480px]:grid-cols-3">
              {countries.map((country) => (
                <button
                  key={country.id}
                  type="button"
                  aria-pressed={selectedCountry === country.id}
                  onClick={() => {
                    setSelectedCountry(country.id)
                    setSelectedSector(null)
                    setSelectedIndustry(null)
                    setSelectedRole(null)
                    setOtherRole('')
                    setSelectedExperience(null)
                    setSelectedPackageId(null)
                    setSelectedAddOns([])
                    setExperienceBandId(null)
                    setAdditionalCountryCode(null)
                    setRoleSearch('')
                  }}
                  className={`flex min-h-[92px] items-center gap-3 rounded-2xl border p-3 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 sm:flex-col sm:justify-center sm:text-center ${
                    selectedCountry === country.id
                      ? 'border-blue-500 bg-blue-500/[0.08] shadow-sm'
                      : 'border-[var(--border)] bg-[var(--surface)] hover:border-blue-500/50'
                  }`}
                >
                  <img src={country.flag} alt={`${country.name} flag`} className="h-7 w-10 rounded-md object-cover shadow-sm" />
                  <span className="text-sm font-semibold">{country.name}</span>
                  {selectedCountry === country.id && <Check size={16} className="ml-auto text-blue-500 sm:hidden" />}
                </button>
              ))}
            </div>
          </SelectionSection>
          )}

          {selectedCountry && (
          <SelectionSection number="3" title="Employment sector">
            <div className="grid grid-cols-1 gap-2 min-[480px]:grid-cols-2">
              {RESUME_EMPLOYMENT_SECTORS.map((sector) => {
                const Icon = sectorIcons[sector.id] || Briefcase
                return (
                  <button
                    key={sector.id}
                    type="button"
                    aria-pressed={selectedSector === sector.id}
                    onClick={() => {
                      setSelectedSector(sector.id)
                      setSelectedIndustry(null)
                      setSelectedRole(null)
                      setOtherRole('')
                      setRoleSearch('')
                      setSelectedExperience(null)
                      setExperienceBandId(null)
                    }}
                    className={`flex min-h-[62px] items-center gap-3 rounded-xl border px-3 py-3 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${
                      selectedSector === sector.id
                        ? 'border-blue-500 bg-blue-500/[0.08] text-blue-600 dark:text-blue-300'
                        : 'border-[var(--border)] bg-[var(--surface)] hover:border-blue-500/45'
                    }`}
                  >
                    <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-lg ${
                      selectedSector === sector.id ? 'bg-blue-500/15' : 'bg-[var(--card)]'
                    }`}>
                      <Icon size={18} />
                    </span>
                    <span className="flex-1 text-xs font-semibold leading-5 sm:text-sm">{sector.name}</span>
                    {selectedSector === sector.id && <Check size={16} />}
                  </button>
                )
              })}
            </div>
          </SelectionSection>
          )}

          {selectedCountry && selectedSector && (
            <SelectionSection number="4" title="Industry">
              <label htmlFor="resume-industry" className="sr-only">Choose industry</label>
              <div className="relative">
                <select
                  id="resume-industry"
                  value={selectedIndustry || ''}
                  onChange={(event) => {
                    setSelectedIndustry(event.target.value || null)
                    setSelectedRole(null)
                    setOtherRole('')
                    setSelectedExperience(null)
                    setRoleSearch('')
                    setRoleOpen(false)
                  }}
                  className="h-12 w-full appearance-none rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 pr-11 text-sm text-[var(--foreground)] outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
                >
                  <option value="">Choose an industry</option>
                  {industries.map((industry) => (
                    <option key={industry.id} value={industry.id}>{industry.name}</option>
                  ))}
                </select>
                <ChevronDown size={17} className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
              </div>
            </SelectionSection>
          )}

          {selectedCountry && selectedSector && selectedIndustry && (
            <SelectionSection number="5" title="Target job role">
              {selectedIndustry === 'other' ? (
                <div>
                  <label htmlFor="resume-other-role" className="text-xs font-semibold">Enter your profession</label>
                  <input
                    id="resume-other-role"
                    value={otherRole}
                    onChange={(event) => setOtherRole(event.target.value)}
                    placeholder="Type a job role not listed"
                    className="mt-2 h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm outline-none transition placeholder:text-[var(--muted)] focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
                  />
                </div>
              ) : (
                <div className="relative">
                  <label htmlFor="resume-role-search" className="sr-only">Search job roles</label>
                  <div className="relative">
                    <Search size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[var(--muted)]" />
                    <input
                      ref={roleInputRef}
                      id="resume-role-search"
                      role="combobox"
                      aria-autocomplete="list"
                      aria-expanded={roleOpen}
                      aria-controls="resume-role-options"
                      aria-activedescendant={roleOpen && filteredRoles[highlightedRole]
                        ? `resume-role-${filteredRoles[highlightedRole].id}`
                        : undefined}
                      autoComplete="off"
                      value={roleOpen ? roleSearch : selectedRoleDetails?.name || ''}
                      onFocus={() => {
                        setRoleSearch('')
                        setRoleOpen(true)
                        setHighlightedRole(-1)
                      }}
                      onChange={(event) => {
                        setRoleSearch(event.target.value)
                        setHighlightedRole(-1)
                        setRoleOpen(true)
                      }}
                      onKeyDown={handleRoleKeyDown}
                      onBlur={() => {
                        window.setTimeout(() => {
                          setRoleOpen(false)
                          setRoleSearch(selectedRoleDetails?.name || '')
                        }, 120)
                      }}
                      placeholder="Search and choose a role"
                      className="h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] pl-11 pr-4 text-sm outline-none transition placeholder:text-[var(--muted)] focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
                    />
                  </div>
                  {roleOpen && (
                    <div
                      id="resume-role-options"
                      role="listbox"
                      aria-label="Matching job roles"
                      className="absolute z-30 mt-2 max-h-60 w-full overflow-y-auto rounded-xl border border-[var(--border)] bg-[var(--card)] p-1.5 shadow-xl [scrollbar-width:thin]"
                    >
                      {filteredRoles.length ? filteredRoles.map((role, index) => (
                        <button
                          key={role.id}
                          id={`resume-role-${role.id}`}
                          type="button"
                          role="option"
                          aria-selected={selectedRole === role.id}
                          onMouseDown={(event) => event.preventDefault()}
                          onMouseEnter={() => setHighlightedRole(index)}
                          onClick={() => chooseRole(role)}
                          className={`flex min-h-10 w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm ${
                            highlightedRole === index
                              ? 'bg-blue-500/10 text-blue-600 dark:text-blue-300'
                              : 'hover:bg-[var(--surface)]'
                          }`}
                        >
                          {role.name}
                          {selectedRole === role.id && <Check size={15} />}
                        </button>
                      )) : (
                        <p className="px-3 py-4 text-sm text-[var(--muted)]">No matching roles. Choose “Other Job Roles” to enter a profession.</p>
                      )}
                    </div>
                  )}
                  {selectedRoleDetails && !roleOpen && (
                    <p className="mt-2 text-xs text-[var(--muted)]">
                      Selected: <span className="font-semibold text-[var(--foreground)]">{selectedRoleDetails.name}</span>
                    </p>
                  )}
                </div>
              )}
            </SelectionSection>
          )}

          {selectedResumeType && selectedCountry && selectedSector &&
          selectedIndustry && (selectedRole || otherRole.trim()) && (
            <SelectionSection number="6" title="Experience level">
              <div className="space-y-4">
                {experienceGroups.map((group) => (
                  <fieldset key={group.id}>
                    <legend className="mb-2 text-xs font-semibold text-[var(--muted)]">{group.name}</legend>
                    <div className="grid grid-cols-1 gap-2 min-[520px]:grid-cols-2">
                      {group.levels.map((level) => (
                        <button
                          key={level.id}
                          type="button"
                          aria-pressed={selectedExperience === level.id}
                          onClick={() => {
                            setSelectedExperience(level.id)
                            if (!['career-change', 'career-restart'].includes(level.id)) {
                              setExperienceBandId(null)
                            }
                          }}
                          className={`flex min-h-11 items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-medium transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-500 ${
                            selectedExperience === level.id
                              ? 'border-blue-500 bg-blue-500/[0.08] text-blue-600 dark:text-blue-300'
                              : 'border-[var(--border)] bg-[var(--surface)] hover:border-blue-500/45'
                          }`}
                        >
                          <span>{level.name}</span>
                          {selectedExperience === level.id && <Check size={15} />}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                ))}
              </div>
            </SelectionSection>
          )}

          {['career-change', 'career-restart'].includes(selectedExperience) && (
            <SelectionSection number="7" title="Applicable experience band">
              <label className="block text-sm font-medium">
                Choose the band that best applies
                <select
                  value={experienceBandId || ''}
                  onChange={(event) => setExperienceBandId(event.target.value || null)}
                  className="mt-2 h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm"
                >
                  <option value="">Select an experience band</option>
                  {CAREER_EXPERIENCE_BANDS.map((band) => (
                    <option key={band.id} value={band.id}>
                      {band.name} · +{formatStorePaise(band.price * 100)}
                    </option>
                  ))}
                </select>
              </label>
            </SelectionSection>
          )}

          {selectedExperience && selectedCountry && (
            <SelectionSection number="8" title="Resume package">
              {packageOptions.length ? (
                <div className="space-y-2">
                  {packageOptions.map((option) => {
                    const pricing = getCareerConfigurationPricing(product, {
                      countryCode: selectedCountry,
                      resumeTypeId: selectedResumeType,
                      sectorId: selectedSector,
                      industryId: selectedIndustry,
                      jobRoleId: selectedRole,
                      otherJobRole: otherRole,
                      experienceLevelId: selectedExperience,
                      experienceBandId,
                      packageId: option.id,
                      addOnIds: selectedAddOns,
                      additionalJobRole,
                      additionalCountryCode,
                      deliverySpeed
                    })
                    const optionPrice = pricing
                      ? formatStorePaise(pricing.totalPaise)
                      : configurationComplete && experienceBandId
                        ? 'Contact for pricing'
                        : startingPriceBreakdown?.subtotalPaise !== null &&
                            startingPriceBreakdown?.subtotalPaise !== undefined
                          ? `From ${formatStorePaise(startingPriceBreakdown.subtotalPaise)}`
                          : 'Contact for pricing'
                    return (
                      <button
                        key={option.id}
                        type="button"
                        aria-pressed={selectedPackageId === option.id}
                        onClick={() => setSelectedPackageId(option.id)}
                        className={`w-full rounded-2xl border p-4 text-left transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${
                          selectedPackageId === option.id
                            ? 'border-blue-500 bg-blue-500/[0.06] shadow-sm'
                            : 'border-[var(--border)] bg-[var(--surface)] hover:border-blue-500/45'
                        }`}
                      >
                        <span className="flex items-start justify-between gap-3">
                          <span>
                            <span className="block text-sm font-bold">{option.name}</span>
                            <span className="mt-1 block text-xs leading-5 text-[var(--muted)]">
                              {option.features?.length
                                ? option.features.join(' · ')
                                : 'Configuration-specific scope and price are confirmed before ordering.'}
                            </span>
                          </span>
                          <span className="shrink-0 text-right">
                            <span className={`block text-sm font-bold ${optionPrice === 'Contact for pricing' ? 'text-amber-600 dark:text-amber-300' : ''}`}>
                              {optionPrice}
                            </span>
                            {selectedPackageId === option.id && <Check size={15} className="ml-auto mt-2 text-blue-500" />}
                          </span>
                        </span>
                      </button>
                    )
                  })}
                </div>
              ) : (
                <div className="rounded-2xl bg-[var(--surface)] p-4">
                  <p className="text-sm font-semibold">Pricing to be confirmed</p>
                  <p className="mt-1 text-xs leading-5 text-[var(--muted)]">
                    No published resume package is available for {selectedMarket?.name}. Contact us to discuss this market.
                  </p>
                </div>
              )}
            </SelectionSection>
          )}

          {selectedPackage && CAREER_ADD_ONS.length > 0 && (
            <SelectionSection number="9" title="Optional add-ons">
              <div className="space-y-2">
                {CAREER_ADD_ONS
                  .filter((addon) =>
                    addon.id !== 'additional-job-role-fresher' ||
                    selectedResumeType === 'fresher'
                  )
                  .filter((addon) =>
                    addon.id !== 'additional-job-role-professional' ||
                    selectedResumeType === 'professional'
                  )
                  .map((addon) => {
                  const isSelected = selectedAddOns.includes(addon.id)
                  return (
                    <label
                      key={addon.id}
                      className="flex cursor-pointer items-center gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={(event) => setSelectedAddOns((previous) =>
                          event.target.checked
                            ? [...previous, addon.id]
                            : previous.filter((id) => id !== addon.id)
                        )}
                        className="h-4 w-4 accent-blue-600"
                      />
                      <span className="font-medium">{addon.name}</span>
                      <span className="ml-auto text-xs text-[var(--muted)]">
                        +{formatStorePaise(addon.price * 100)}
                      </span>
                    </label>
                  )
                })}
              </div>
              {selectedAddOns.some((id) => id.startsWith('additional-job-role-')) && (
                <label className="mt-4 block text-sm font-medium">
                  Additional target job role
                  <input
                    value={additionalJobRole}
                    onChange={(event) => setAdditionalJobRole(event.target.value)}
                    className="mt-2 h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm"
                    placeholder="Enter the additional role"
                  />
                </label>
              )}
              {selectedAddOns.includes('additional-country-version') && (
                <label className="mt-4 block text-sm font-medium">
                  Additional target country
                  <select
                    value={additionalCountryCode || ''}
                    onChange={(event) => setAdditionalCountryCode(event.target.value || null)}
                    className="mt-2 h-12 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 text-sm"
                  >
                    <option value="">Choose a different country</option>
                    {countries.filter((country) => country.id !== selectedCountry).map((country) => (
                      <option key={country.id} value={country.id}>{country.name}</option>
                    ))}
                  </select>
                </label>
              )}
            </SelectionSection>
          )}

          <SelectionSection number="10" title="Delivery">
            <div className="grid gap-2 sm:grid-cols-2">
              {[
                ['standard', 'Standard delivery'],
                ['priority', 'Priority delivery · +₹99']
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  aria-pressed={deliverySpeed === value}
                  onClick={() => setDeliverySpeed(value)}
                  className={`rounded-xl border p-3 text-left text-sm font-semibold ${
                    deliverySpeed === value
                      ? 'border-blue-500 bg-blue-500/[0.08]'
                      : 'border-[var(--border)] bg-[var(--surface)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </SelectionSection>

          <StoreCustomerInputs
            productId={product.id}
            serviceName={product.name}
            customerRequirements={customerRequirements}
            customerDocuments={customerDocuments}
            filesById={documentFiles}
            otherDocumentCount={otherDocumentCount}
            duplicateDocuments={duplicateDocuments}
            onRequirementsChange={onCustomerRequirementsChange}
            onDocumentsChange={onCustomerDocumentsChange}
          />

          <section className="rounded-3xl border border-blue-500/20 bg-blue-500/[0.04] p-4 sm:p-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="text-xs font-medium text-[var(--muted)]">Configuration price</p>
                <p className={`mt-1 text-xl font-bold ${configurationComplete && !resumePricing ? 'text-amber-600 dark:text-amber-300' : ''}`}>
                  {price}
                </p>
              </div>
              <span className="text-right text-xs text-[var(--muted)]">
                Tax collection disabled<br />Payment is not enabled
              </span>
            </div>
            {resumePricing?.lines?.length > 0 && (
              <dl className="mt-4 space-y-2 border-t border-blue-500/15 pt-4 text-sm">
                {resumePricing.lines.map((line) => (
                  <div key={line.label} className="flex justify-between gap-3">
                    <dt className="text-[var(--muted)]">{line.label}</dt>
                    <dd className="font-medium">
                      {line.included ? 'Included' : formatStorePaise(line.amountPaise)}
                    </dd>
                  </div>
                ))}
                <div className="flex justify-between border-t border-blue-500/15 pt-2 font-bold">
                  <dt>Subtotal</dt>
                  <dd>{formatStorePaise(resumePricing.totalPaise)}</dd>
                </div>
                {resumePricing.isProvisional && (
                  <p className="text-xs text-amber-700 dark:text-amber-300">
                    Professional ATS and Premium pricing is provisional pending final approval.
                  </p>
                )}
              </dl>
            )}
            <div className="mt-4 grid grid-cols-[1fr_auto] gap-2">
              <button
                type="button"
                disabled={!canPurchase}
                onClick={inCart && !editingCartItem ? onViewCart : onAddToCart}
                className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-blue-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-45"
              >
                {inCart && !editingCartItem
                  ? <CheckCircle2 size={17} />
                  : <ShoppingCart size={17} />}
                {inCart && !editingCartItem
                  ? 'View Cart'
                  : editingCartItem
                    ? 'Save changes'
                    : 'Add to Cart'}
              </button>
              <button
                type="button"
                aria-label={inWishlist ? 'Remove from wishlist' : 'Add to wishlist'}
                aria-pressed={inWishlist}
                onClick={onWishlist}
                className={`grid h-12 w-12 place-items-center rounded-xl border transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 ${
                  inWishlist
                    ? 'border-rose-500/40 bg-rose-500/10 text-rose-500'
                    : 'border-[var(--border)] bg-[var(--card)] hover:border-rose-500/40 hover:text-rose-500'
                }`}
              >
                <Heart size={19} fill={inWishlist ? 'currentColor' : 'none'} />
              </button>
            </div>
            <button
              type="button"
              disabled={!canPurchase}
              onClick={onBuyNow}
              className="mt-2 w-full rounded-xl border border-blue-500/30 px-4 py-3 text-sm font-semibold text-blue-600 transition hover:bg-blue-500/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-500 disabled:cursor-not-allowed disabled:opacity-45 dark:text-blue-300"
            >
              Continue with selected configuration
            </button>
            {!canPurchase && (
              <p className="mt-3 text-center text-xs leading-5 text-[var(--muted)]">
                {configurationComplete
                  ? 'This configuration does not have approved pricing yet. Contact us for a quote.'
                  : 'Complete the required selections to review configuration-specific pricing.'}
              </p>
            )}
            <Link
              to={`/contact?${enquiryParams.toString()}`}
              className="mt-3 flex items-center justify-center gap-2 text-sm font-semibold text-blue-600 hover:underline dark:text-blue-300"
            >
              <MessageCircle size={16} />
              Discuss requirements
              <ArrowRight size={15} />
            </Link>
            {feedback && (
              <p
                role={feedback.success ? 'status' : 'alert'}
                className={`mt-3 rounded-xl p-3 text-sm ${
                  feedback.success
                    ? 'bg-emerald-500/10 text-emerald-600'
                    : 'bg-amber-500/10 text-amber-700 dark:text-amber-300'
                }`}
              >
                {feedback.message}
                <button type="button" onClick={() => setFeedback(null)} className="ml-3 text-xs font-semibold underline">Dismiss</button>
              </p>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
