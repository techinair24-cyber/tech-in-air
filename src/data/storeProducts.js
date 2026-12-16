
import { getPriceBreakdown } from '../lib/storePricing.js'
import { RESUME_INDUSTRIES, RESUME_JOB_ROLES, RESUME_EXPERIENCE_LEVELS, RESUME_PACKAGES, RESUME_ADD_ONS } from './resumeConfiguration.js'
import { MARKETPLACE_CATEGORIES, createDraftMarketplaceProducts } from './marketplaceConfiguration.js'
import { CAREER_PRICING, CAREER_SERVICE_IDS } from './careerServices.js'
import { digitalInvitationProducts, INVITATION_OCCASIONS } from './digitalInvitations.js'
import { ACTIVE_GAMING_PRODUCTS, DRAFT_GAMING_PRODUCTS } from './gamingAssets.js'
import { getStoreProductCover } from './storeProductImages.js'
import {
  COMING_SOON_CREATOR_KIT_PRODUCTS,
  CREATOR_KIT_SUBCATEGORIES
} from './socialMediaCreatorKits.js'

export {
  formatStorePrice,
  getCartPriceBreakdown,
  formatStorePaise,
  getPriceBreakdown,
  STORE_TAX_ENABLED,
  STORE_TAX_RATE
} from '../lib/storePricing.js'

export const RESUME_MARKETS = [
  {
    id: 'india',
    name: 'India',
    flag: '/Images/store/flags/india.svg',
    pageSize: 'A4 is commonly used; confirm any employer requirements.',
    photoPreference: 'Photo use depends on the role and employer requirements.',
    structure: 'Use a clear, role-focused structure suited to the target opportunity.'
  },
  {
    id: 'germany',
    name: 'Germany',
    flag: '/Images/store/flags/germany.svg',
    pageSize: 'A4 is commonly used; confirm any employer requirements.',
    photoPreference: 'A photo may be optional; include one only if preferred or requested.',
    structure: 'Use a structured format tailored to the role and employer expectations.'
  },
  {
    id: 'usa',
    name: 'USA',
    flag: '/Images/store/flags/usa.svg',
    pageSize: 'US Letter is commonly used; confirm any employer requirements.',
    photoPreference: 'Photos are generally omitted from US-style resumes.',
    structure: 'Use a concise, role-focused structure and follow the employer instructions.'
  }
]

export const RESUME_SERVICE_TYPES = [
  { id: 'fresher-resume', name: 'Professional & Fresher Resume Services' },
  { id: CAREER_SERVICE_IDS.complete, name: 'Complete Career Package' },
  { id: CAREER_SERVICE_IDS.linkedin, name: 'LinkedIn Profile Services' },
  { id: CAREER_SERVICE_IDS.updates, name: 'Resume Review & Update Services' }
]

export const STORE_CATEGORIES = [
  {
    id: 'career',
    name: 'Career & Resume Services',
    description: 'Professional resumes, cover letters and career resources.',
    image: '/Images/store/career.webp',
    subcategories: RESUME_SERVICE_TYPES
  },
  {
    id: 'source-code',
    name: 'Source Codes',
    description: 'Explore reusable code and software development resources.',
    image: '/Images/store/source-code.webp',
    subcategories: MARKETPLACE_CATEGORIES.find((category) => category.id === 'source-code')?.families.map((name, index) => ({
      id: `source-code-family-${index + 1}`,
      name
    })) || []
  },
  {
    id: 'learning-projects',
    name: 'Ready-made Learning Projects',
    description: 'Practical technology projects designed for learning.',
    image: '/Images/store/learning-projects.webp',
    subcategories: MARKETPLACE_CATEGORIES.find((category) => category.id === 'learning-projects')?.families.map((name, index) => ({
      id: `learning-projects-family-${index + 1}`,
      name
    })) || []
  },
  {
    id: 'documentation',
    name: 'Documentation & Templates',
    description: 'Professional documents, presentations and editable templates.',
    image: '/Images/store/documentation.webp',
    subcategories: MARKETPLACE_CATEGORIES.find((category) => category.id === 'documentation')?.families.map((name, index) => ({
      id: `documentation-family-${index + 1}`,
      name
    })) || []
  },
  {
    id: 'digital-design',
    name: 'Digital Design Services',
    description: 'Creative designs for individuals, brands and businesses.',
    image: '/Images/store/digital-design.webp',
    subcategories: MARKETPLACE_CATEGORIES.find((category) => category.id === 'digital-design')?.families.map((name, index) => ({
      id: `digital-design-family-${index + 1}`,
      name
    })) || []
  },
  {
    id: 'technical-support',
    name: 'Technical Support',
    description: 'Expert assistance with software, code and technology.',
    image: '/Images/store/technical-support.webp',
    subcategories: MARKETPLACE_CATEGORIES.find((category) => category.id === 'technical-support')?.families.map((name, index) => ({
      id: `technical-support-family-${index + 1}`,
      name
    })) || []
  },
  {
    id: 'invitations',
    name: 'Digital Invitation Cards',
    description: 'Personalized digital invitations for weddings, family occasions, celebrations and business events. No physical cards are printed or shipped.',
    image: '/Images/store/invitations.webp',
    subcategories: INVITATION_OCCASIONS
  },
  {
    id: 'creator-kits',
    name: 'Social Media Creator Kits',
    description: 'Creative resources for content creators and influencers.',
    image: '/Images/store/creator-kits.webp',
    subcategories: CREATOR_KIT_SUBCATEGORIES
  },
  {
    id: 'gaming',
    name: 'Gaming Assets',
    description: 'Gaming graphics, streaming overlays and original game assets.',
    image: '/Images/store/gaming.webp',
    subcategories: MARKETPLACE_CATEGORIES.find((category) => category.id === 'gaming')?.families.map((name, index) => ({
      id: `gaming-family-${index + 1}`,
      name
    })) || []
  }
]

export const PRODUCT_TYPES = {
  DIGITAL: 'digital_download',
  CUSTOM: 'custom_service'
}

export const PRODUCT_STATUS = {
  DRAFT: 'draft',
  ACTIVE: 'active',
  COMING_SOON: 'coming-soon',
  UNAVAILABLE: 'unavailable',
  ARCHIVED: 'archived'
}

export const PRODUCT_TYPE_LABELS = {
  digital_download: 'Digital Download',
  custom_service: 'Custom Service'
}

export const STORE_SORT_OPTIONS = [
  { value: 'featured', label: 'Featured' },
  { value: 'newest', label: 'Newest Arrivals' },
  { value: 'price-low', label: 'Price: Low to High' },
  { value: 'price-high', label: 'Price: High to Low' },
  { value: 'name', label: 'Name: A to Z' }
]

function careerPackage(id, name, price, details = {}) {
  return {
    id,
    name,
    status: PRODUCT_STATUS.ACTIVE,
    availability: 'available',
    price,
    salePrice: null,
    features: [],
    deliveryDuration: null,
    revisions: null,
    fileFormats: [],
    requirements: [],
    ...details
  }
}

const resumePackages = RESUME_MARKETS.flatMap((market) =>
  ['fresher', 'professional'].flatMap((resumeTypeId) =>
    Object.entries(CAREER_PRICING.resume[resumeTypeId][market.id]).map(
      ([tier, price]) => {
        const id = resumeTypeId === 'fresher' && market.id === 'india' && tier === 'basic'
          ? 'india-basic-resume'
          : `${resumeTypeId}-${market.id}-${tier}-resume`
        return careerPackage(
          id,
          `${market.name} ${resumeTypeId === 'fresher' ? 'Fresher' : 'Professional'} ${tier === 'ats' ? 'ATS-Friendly' : tier === 'premium' ? 'Premium' : 'Basic'} Resume`,
          price,
          {
            countryCode: market.id,
            resumeTypeId,
            tier,
            features: tier === 'ats'
              ? ['ATS-friendly formatting']
              : tier === 'premium'
                ? ['ATS-friendly formatting', 'Premium presentation']
                : ['Role-focused resume'],
            deliveryDuration: 'To be confirmed',
            revisions: 'To be confirmed',
            fileFormats: ['PDF', 'DOCX']
          }
        )
      }
    )
  )
)

const completeCareerPackages = RESUME_MARKETS.flatMap((market) =>
  ['fresher', 'professional'].map((resumeTypeId) =>
    careerPackage(
      `${market.id}-complete-career-${resumeTypeId}`,
      `Complete Career Package · ${resumeTypeId === 'fresher' ? 'Fresher' : 'Professional'}`,
      CAREER_PRICING.complete[resumeTypeId][market.id],
      {
        countryCode: market.id,
        resumeTypeId,
        features: [
          'Premium ATS-friendly resume',
          'Cover letter',
          'Editable Word document',
          'One correction',
          'LinkedIn profile optimization'
        ],
        deliveryDuration: 'To be confirmed',
        revisions: 'One correction',
        fileFormats: ['PDF', 'DOCX']
      }
    )
  )
)

const linkedinPackages = RESUME_MARKETS.flatMap((market) => [
  careerPackage(
    `${market.id}-linkedin-optimization`,
    `${market.name} · Existing Profile Optimization`,
    CAREER_PRICING.linkedin.optimization[market.id],
    {
      countryCode: market.id,
      linkedinServiceOption: 'optimization',
      features: ['Headline and summary refresh', 'Skills and keyword alignment']
    }
  ),
  ...['fresher', 'professional'].map((resumeTypeId) =>
    careerPackage(
      `${market.id}-linkedin-complete-setup-${resumeTypeId}`,
      `${market.name} · Complete Profile Setup · ${resumeTypeId === 'fresher' ? 'Fresher' : 'Professional'}`,
      resumeTypeId === 'professional'
        ? CAREER_PRICING.linkedin.professionalSetup[market.id]
        : CAREER_PRICING.linkedin.completeSetup[market.id],
      {
        countryCode: market.id,
        linkedinServiceOption: 'complete-setup',
        resumeTypeId,
        features: ['Headline and summary', 'Experience descriptions', 'Skills and keyword alignment']
      }
    )
  )
])

const resumeUpdatePackages = [
  ['resume-review', 'Resume Review'],
  ['resume-update', 'Resume Update'],
  ['template-customization', 'Template Customization'],
  ['job-role-change-fresher', 'Job Role Change · Fresher'],
  ['job-role-change-professional', 'Job Role Change · Professional'],
  ['resume-country-conversion', 'Resume Country Conversion']
].map(([serviceId, name]) =>
  careerPackage(
    `career-update-${serviceId}`,
    name,
    CAREER_PRICING.updates[serviceId],
    { serviceId, features: ['Scope confirmed before service begins'] }
  )
)

export const storeProducts = [
  {
    id: 'career-fresher-resume',
    slug: 'fresher-resume',
    name: 'Professional & Fresher Resume Services',
    categoryId: 'career',
    subcategoryId: 'fresher-resume',
    type: PRODUCT_TYPES.CUSTOM,
    status: PRODUCT_STATUS.ACTIVE,
    shortDescription: 'Resume support for freshers and experienced professionals across IT, Non-IT, Engineering, BPO, Healthcare and other industries.',
    description: 'Professional resume services support both freshers and experienced professionals, including students and internship applicants, diploma, graduate and postgraduate freshers, senior professionals, managers, executives, career changers and returners. Configure a target role across IT, Non-IT, Engineering, BPO, Healthcare and other industries. Country-specific formats and requirements vary. Employment, ATS scores or interview selection are not guaranteed.',
    thumbnail: getStoreProductCover({
      id: 'career-fresher-resume',
      thumbnail: '/Images/store/career/fresher-resume.webp'
    }),
    countryOptions: RESUME_MARKETS.map((market) => market.id),
    careerServiceType: 'resume',
    packages: resumePackages,
    featured: true,
    tags: ['Fresher & Professional', 'IT & Non-IT', 'International Resumes'],
    searchTerms: [
      'Fresher Resume',
      'Experienced Resume',
      'Professional Resume Services',
      'Professional & Fresher Resume Services'
    ],
    requirements: [],
    usageLicense: '',
    createdAt: ''
  },
  {
    id: 'career-complete-career-package',
    slug: 'complete-career-package',
    name: 'Complete Career Package',
    categoryId: 'career',
    subcategoryId: CAREER_SERVICE_IDS.complete,
    careerServiceType: 'complete',
    type: PRODUCT_TYPES.CUSTOM,
    status: PRODUCT_STATUS.ACTIVE,
    shortDescription: 'A complete career package with an ATS-friendly resume, cover letter, editable document and LinkedIn profile service.',
    description: 'A coordinated career package for freshers and professionals. Choose a target country and experience level, then select existing LinkedIn profile optimization or complete profile setup. Prices vary by market and experience band. Employment, ATS scores or interview selection are not guaranteed.',
    thumbnail: getStoreProductCover({
      id: 'career-complete-career-package',
      thumbnail: '/Images/store/career/complete-career-package.webp'
    }),
    countryOptions: RESUME_MARKETS.map((market) => market.id),
    packages: completeCareerPackages,
    featured: false,
    tags: ['Resume', 'Cover Letter', 'LinkedIn'],
    requirements: [],
    usageLicense: '',
    createdAt: ''
  },
  {
    id: 'career-linkedin-profile-services',
    slug: 'linkedin-profile-services',
    name: 'LinkedIn Profile Services',
    categoryId: 'career',
    subcategoryId: CAREER_SERVICE_IDS.linkedin,
    careerServiceType: 'linkedin',
    type: PRODUCT_TYPES.CUSTOM,
    status: PRODUCT_STATUS.ACTIVE,
    shortDescription: 'Optimize an existing LinkedIn profile or request complete profile setup.',
    description: 'Select existing profile optimization or complete LinkedIn profile setup and a target job market. The profile URL field on this page is not saved to your browser. Optional requirements are saved with this cart item and securely associated with your order. Secure profile submission will be arranged separately before service delivery.',
    thumbnail: getStoreProductCover({
      id: 'career-linkedin-profile-services',
      thumbnail: '/Images/store/career/linkedin-profile.webp'
    }),
    countryOptions: RESUME_MARKETS.map((market) => market.id),
    packages: linkedinPackages,
    featured: false,
    tags: ['LinkedIn', 'Profile Optimization', 'Profile Setup'],
    requirements: [],
    usageLicense: '',
    createdAt: ''
  },
  {
    id: 'career-resume-review-update-services',
    slug: 'resume-review-update-services',
    name: 'Resume Review & Update Services',
    categoryId: 'career',
    subcategoryId: CAREER_SERVICE_IDS.updates,
    careerServiceType: 'updates',
    type: PRODUCT_TYPES.CUSTOM,
    status: PRODUCT_STATUS.ACTIVE,
    shortDescription: 'Choose a resume review, update, template customization, role change or country conversion.',
    description: 'Select one of the fixed-price resume review and update services. Job role changes require the new target role. Country conversion requires both the current and target country. Optional supporting documents are uploaded securely after an order is created. Do not include passwords, one-time codes, or account credentials.',
    thumbnail: getStoreProductCover({
      id: 'career-resume-review-update-services',
      thumbnail: '/Images/store/career/resume-review-update.webp'
    }),
    countryOptions: RESUME_MARKETS.map((market) => market.id),
    packages: resumeUpdatePackages,
    featured: false,
    tags: ['Resume Review', 'Resume Update', 'Country Conversion'],
    requirements: [],
    usageLicense: '',
    createdAt: ''
  },
  ...digitalInvitationProducts,
  ...ACTIVE_GAMING_PRODUCTS,
  ...DRAFT_GAMING_PRODUCTS,
  ...COMING_SOON_CREATOR_KIT_PRODUCTS,
  ...createDraftMarketplaceProducts()
]

export function getStoreProductCategoryIds(product) {
  return [...new Set([
    product?.categoryId,
    ...(Array.isArray(product?.additionalCategoryIds) ? product.additionalCategoryIds : [])
  ].filter(Boolean))]
}

export function getStoreProductForCategory(product, categoryId) {
  if (!product || !getStoreProductCategoryIds(product).includes(categoryId)) return null
  if (product.categoryId === categoryId) return product
  return {
    ...product,
    categoryId,
    ...(product.categoryListings?.[categoryId] || {})
  }
}

export function getStoreCategory(categoryId) {
  return STORE_CATEGORIES.find(
    (category) => category.id === categoryId
  ) || null
}

export function getStoreProduct(slug, products = storeProducts) {
  return products.find(
    (product) =>
      product.slug === slug &&
      (
        (product.status === PRODUCT_STATUS.ACTIVE && getPublishedPackages(product).length > 0) ||
        product.status === PRODUCT_STATUS.COMING_SOON
      )
  ) || null
}

export function getPublishedPackages(product, countryCode = null) {
  const packages = Array.isArray(product?.packages)
    ? product.packages
    : []

  return packages.filter((packageOption) => {
    if (
      packageOption.status !== PRODUCT_STATUS.ACTIVE ||
      !['available', 'contact'].includes(
        packageOption.availability
      )
    ) {
      return false
    }

    return !countryCode || packageOption.countryCode === countryCode
  })
}

export function getPublishedPackage(
  product,
  packageId,
  countryCode = null
) {
  return getPublishedPackages(product, countryCode).find(
    (packageOption) => packageOption.id === packageId
  ) || null
}

export function isPackagePurchasable(packageOption) {
  return Boolean(
    packageOption?.status === PRODUCT_STATUS.ACTIVE &&
    packageOption.availability === 'available' &&
    getPriceBreakdown(packageOption).subtotalPaise !== null
  )
}

export function getProductStartingPrice(
  product,
  countryCode = null
) {
  const prices = getPublishedPackages(product, countryCode)
    .map((packageOption) => {
      const paise = getPriceBreakdown(packageOption).subtotalPaise

      return paise === null ? null : paise
    })
    .filter((paise) => paise !== null)

  return prices.length ? Math.min(...prices) : null
}

export function getProductStartingPackage(
  product,
  countryCode = null
) {
  return getPublishedPackages(product, countryCode)
    .map((packageOption) => ({
      packageOption,
      pricePaise:
        getPriceBreakdown(packageOption).subtotalPaise
    }))
    .filter((entry) => entry.pricePaise !== null)
    .sort((a, b) => a.pricePaise - b.pricePaise)[0]
    ?.packageOption || null
}

export function getCategoryStartingPrice(
  categoryId,
  products = storeProducts
) {
  const startingPackage = getCategoryStartingPackage(
    categoryId,
    products
  )

  return startingPackage
    ? getPriceBreakdown(startingPackage).subtotalPaise
    : null
}

export function getCategoryStartingPackage(
  categoryId,
  products = storeProducts
) {
  return products
    .filter(
      (product) =>
        getStoreProductCategoryIds(product).includes(categoryId) &&
        product.status === PRODUCT_STATUS.ACTIVE &&
        (categoryId !== 'invitations' || product.priceApproval === 'approved')
    )
    .map((product) => getProductStartingPackage(product))
    .filter(Boolean)
    .sort((a, b) =>
      getPriceBreakdown(a).subtotalPaise -
      getPriceBreakdown(b).subtotalPaise
    )[0] || null
}

export function getCategoryAvailability(
  categoryId,
  products = storeProducts
) {
  return products.some(
    (product) =>
      getStoreProductCategoryIds(product).includes(categoryId) &&
      product.status === PRODUCT_STATUS.ACTIVE &&
      getPublishedPackages(product).length > 0
  )
    ? 'contact'
    : 'coming-soon'
}

export function getStoreProducts({
  products = storeProducts,
  category = 'all',
  search = '',
  type = 'all',
  sort = 'featured',
  subcategory = 'all',
  countryCode = null
} = {}) {
  const query = search.trim().toLowerCase()

  const filtered = products.filter((product) => {
    const isComingSoon = product.status === PRODUCT_STATUS.COMING_SOON
    if (
      product.status !== PRODUCT_STATUS.ACTIVE &&
      !isComingSoon
    ) {
      return false
    }

    if (!isComingSoon && getPublishedPackages(product).length === 0) {
      return false
    }

    if (
      category !== 'all' &&
      !getStoreProductCategoryIds(product).includes(category)
    ) {
      return false
    }

    if (
      type !== 'all' &&
      product.type !== type
    ) {
      return false
    }

    if (
      subcategory !== 'all' &&
      product.subcategoryId !== subcategory
    ) {
      return false
    }

    if (
      countryCode &&
      getPublishedPackages(product, countryCode).length === 0
    ) {
      return false
    }

    const categoryDetails = getStoreCategory(category === 'all' ? product.categoryId : category)
    const selectedPackages = getPublishedPackages(
      product,
      countryCode
    )

    const subcategoryName =
      categoryDetails?.subcategories?.find(
        (subcategoryOption) =>
          subcategoryOption.id === product.subcategoryId
      )?.name || ''

    const searchableText = [
      product.name,
      product.description,
      categoryDetails?.name,
      categoryDetails?.description,
      subcategoryName,
      ...(selectedPackages.flatMap((packageOption) => [
        packageOption.name,
        ...(packageOption.features || [])
      ])),
      ...(product.configurationOptions || []),
      ...(product.searchTerms || []),
      ...(category === 'career' || category === 'all' && product.categoryId === 'career' ? [
        'resume',
        'cv',
        ...RESUME_MARKETS
          .filter((market) => product.countryOptions?.includes(market.id))
          .map((market) => market.name),
        ...RESUME_INDUSTRIES.map((industry) => industry.name),
        ...RESUME_JOB_ROLES.map((role) => role.name),
        ...RESUME_EXPERIENCE_LEVELS.map((level) => level.name),
        ...RESUME_PACKAGES.map((resumePackage) => resumePackage.name),
        ...RESUME_ADD_ONS.map((addOn) => addOn.name)
      ] : []),
      ...(product.tags || []),
      ...(product.searchTerms || [])
    ].filter(Boolean).join(' ').toLowerCase()

    return !query || searchableText.includes(query)
  })

  const getPrice = (product) =>
    getProductStartingPrice(product, countryCode) ?? Infinity
  const getDate = (product) =>
    Date.parse(product.createdAt || '') || 0

  const sorted = [...filtered].sort((a, b) => {
    switch (sort) {
      case 'price-low':
      case 'price-high': {
        const priceA = getPrice(a)
        const priceB = getPrice(b)

        if (priceA === priceB) return 0
        if (priceA === Infinity) return 1
        if (priceB === Infinity) return -1

        return sort === 'price-low'
          ? priceA - priceB
          : priceB - priceA
      }

      case 'newest':
        return getDate(b) - getDate(a)

      case 'name':
        return String(a.name || '').localeCompare(
          String(b.name || '')
        )

      default:
        return (
          Number(Boolean(b.featured)) -
          Number(Boolean(a.featured))
        ) || getDate(b) - getDate(a)
    }
  })

  return category === 'all'
    ? sorted
    : sorted.map((product) => getStoreProductForCategory(product, category))
}
