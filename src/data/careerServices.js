import {
  getResumeTypeForExperienceLevel,
  RESUME_EXPERIENCE_LEVELS,
  RESUME_TYPES
} from './resumeConfiguration.js'

export const CAREER_EXPERIENCE_BANDS = [
  { id: 'professional-1-5', name: '1–5 years', price: 50 },
  { id: 'professional-above-5', name: 'Above 5 years', price: 100 },
  { id: 'manager-leadership', name: 'Manager / Leadership', price: 150 }
]

export const CAREER_ADD_ONS = [
  { id: 'cover-letter', name: 'Cover Letter', price: 99 },
  { id: 'resume-review', name: 'Resume Review', price: 49 },
  { id: 'resume-update', name: 'Resume Update', price: 49 },
  { id: 'template-customization', name: 'Template Customization', price: 49 },
  { id: 'additional-job-role-fresher', name: 'Additional Job Role (Fresher)', price: 99 },
  { id: 'additional-job-role-professional', name: 'Additional Job Role (Professional)', price: 199 },
  { id: 'additional-country-version', name: 'Additional Country Version', price: 149 },
  { id: 'editable-document-format', name: 'Editable Word Document', price: 49 },
  { id: 'portfolio-content-assistance', name: 'Portfolio Content Assistance', price: 199 }
]

export const CAREER_SERVICE_IDS = {
  resume: 'resume',
  complete: 'complete-career-package',
  linkedin: 'linkedin-profile-services',
  updates: 'resume-review-update-services'
}

export const CAREER_LINKEDIN_OPTIONS = [
  { id: 'optimization', name: 'Existing Profile Optimization' },
  { id: 'complete-setup', name: 'Complete Profile Setup' }
]

export const CAREER_PRICING = {
  resume: {
    fresher: {
      india: { basic: 99, ats: 149, premium: 199 },
      germany: { basic: 199, ats: 299, premium: 399 },
      usa: { basic: 199, ats: 299, premium: 399 }
    },
    professional: {
      india: { basic: 199, ats: 299, premium: 399 },
      germany: { basic: 299, ats: 399, premium: 499 },
      usa: { basic: 299, ats: 399, premium: 499 }
    }
  },
  complete: {
    fresher: { india: 499, germany: 599, usa: 599 },
    professional: { india: 599, germany: 699, usa: 699 },
    completeSetupSurcharge: 100
  },
  linkedin: {
    optimization: { india: 199, germany: 299, usa: 299 },
    completeSetup: { india: 399, germany: 499, usa: 499 },
    professionalSetup: { india: 599, germany: 799, usa: 799 }
  },
  updates: {
    'resume-review': 49,
    'resume-update': 49,
    'template-customization': 49,
    'job-role-change-fresher': 99,
    'job-role-change-professional': 199,
    'resume-country-conversion': 149
  },
  priorityDelivery: 99
}

const validCountries = new Set(['india', 'germany', 'usa'])
const experienceBandByLevel = {
  'junior-1-3': 'professional-1-5',
  'mid-3-5': 'professional-1-5',
  'experienced-5-10': 'professional-above-5',
  'senior-10-plus': 'professional-above-5',
  'manager-leadership': 'manager-leadership'
}

function packageFor(product, packageId) {
  return product?.packages?.find((item) =>
    item.id === packageId &&
    item.status === 'active' &&
    item.availability === 'available' &&
    Number.isSafeInteger(item.price) &&
    item.price > 0
  ) || null
}

function experienceCharge(configuration) {
  if (configuration.resumeTypeId === 'fresher') {
    return { valid: true, price: 0, label: null }
  }

  const mappedBand = experienceBandByLevel[configuration.experienceLevelId]
  const bandId = mappedBand || configuration.experienceBandId
  const band = CAREER_EXPERIENCE_BANDS.find((item) => item.id === bandId)

  if (!band || (mappedBand && configuration.experienceBandId && mappedBand !== configuration.experienceBandId)) {
    return { valid: false, price: 0, label: null }
  }

  return { valid: true, price: band.price, label: `${band.name} experience` }
}

function validRoleConfiguration(configuration) {
  return Boolean(
    configuration.sectorId &&
    configuration.industryId &&
    (configuration.jobRoleId || configuration.otherJobRole?.trim())
  )
}

function addLine(lines, label, amount, included = false) {
  lines.push({
    label,
    amountPaise: amount * 100,
    included
  })
}

export function getCareerConfigurationPricing(product, rawConfiguration = {}) {
  if (!product || product.categoryId !== 'career') return null

  const configuration = {
    ...rawConfiguration,
    ...(rawConfiguration.configuration || {})
  }
  const packageOption = packageFor(product, configuration.packageId)
  if (!packageOption) return null

  const serviceType = product.careerServiceType
  const countryCode = configuration.countryCode || packageOption.countryCode || null
  const lines = []
  let basePrice = packageOption.price

  if (serviceType === 'resume' || serviceType === 'complete') {
    const type = RESUME_TYPES.find((item) => item.id === configuration.resumeTypeId)
    if (
      !type ||
      !validCountries.has(countryCode) ||
      packageOption.countryCode !== countryCode ||
      packageOption.resumeTypeId !== configuration.resumeTypeId ||
      !validRoleConfiguration(configuration) ||
      !configuration.experienceLevelId ||
      getResumeTypeForExperienceLevel(configuration.experienceLevelId) !== type.id
    ) return null

    const transitionLevel = ['career-change', 'career-restart'].includes(
      configuration.experienceLevelId
    )
    const charge = experienceCharge(configuration)
    if (!charge.valid || (transitionLevel && !configuration.experienceBandId)) return null

    addLine(
      lines,
      serviceType === 'complete'
        ? `Complete Career Package · ${type.name}`
        : `${type.name} · ${packageOption.name}`,
      basePrice
    )
    addLine(lines, charge.label || 'Fresher experience band', charge.price)

    if (serviceType === 'complete') {
      const option = configuration.linkedinServiceOption || 'optimization'
      if (!CAREER_LINKEDIN_OPTIONS.some((item) => item.id === option)) return null

      addLine(lines, 'LinkedIn Profile Optimization (included)', 0, true)
      if (option === 'complete-setup') {
        addLine(
          lines,
          'Complete LinkedIn Profile Setup',
          CAREER_PRICING.complete.completeSetupSurcharge
        )
      }
    }

    const addOnIds = Array.isArray(configuration.addOnIds)
      ? [...new Set(configuration.addOnIds)]
      : []
    const allowedAddOns = serviceType === 'complete'
      ? CAREER_ADD_ONS.filter((item) => ![
          'cover-letter',
          'editable-document-format'
        ].includes(item.id))
      : CAREER_ADD_ONS
    if (addOnIds.some((id) => !allowedAddOns.some((item) => item.id === id))) return null

    for (const id of addOnIds) {
      const addOn = CAREER_ADD_ONS.find((item) => item.id === id)
      if (!addOn) return null
      if (id === 'additional-job-role-fresher' && type.id !== 'fresher') return null
      if (id === 'additional-job-role-professional' && type.id !== 'professional') return null
      if (id.startsWith('additional-job-role-') && !configuration.additionalJobRole?.trim()) return null
      if (id === 'additional-country-version' &&
        (!validCountries.has(configuration.additionalCountryCode) ||
          configuration.additionalCountryCode === countryCode)) return null
      addLine(lines, addOn.name, addOn.price)
    }
  } else if (serviceType === 'linkedin') {
    if (
      !validCountries.has(countryCode) ||
      packageOption.countryCode !== countryCode ||
      !['optimization', 'complete-setup'].includes(configuration.linkedinServiceOption) ||
      packageOption.linkedinServiceOption !== configuration.linkedinServiceOption ||
      (configuration.linkedinServiceOption === 'complete-setup' &&
        (!configuration.resumeTypeId ||
          packageOption.resumeTypeId !== configuration.resumeTypeId))
    ) return null
    addLine(lines, packageOption.name, basePrice)
  } else if (serviceType === 'updates') {
    const serviceId = configuration.serviceId
    if (!serviceId || packageOption.serviceId !== serviceId) return null
    if (serviceId === 'resume-country-conversion') {
      if (
        !validCountries.has(configuration.sourceCountryCode) ||
        !validCountries.has(configuration.targetCountryCode) ||
        configuration.sourceCountryCode === configuration.targetCountryCode
      ) return null
      addLine(lines, `${packageOption.name} (${configuration.sourceCountryCode} → ${configuration.targetCountryCode})`, basePrice)
    } else {
      if (serviceId === 'job-role-change-fresher' &&
        !configuration.targetRole?.trim()) return null
      if (serviceId === 'job-role-change-professional' &&
        !configuration.targetRole?.trim()) return null
      addLine(lines, packageOption.name, basePrice)
    }
  } else {
    return null
  }

  if (configuration.deliverySpeed === 'priority') {
    addLine(lines, 'Priority delivery', CAREER_PRICING.priorityDelivery)
  } else if (configuration.deliverySpeed && configuration.deliverySpeed !== 'standard') {
    return null
  }

  const basePaise = lines.reduce((total, line) => total + line.amountPaise, 0)
  const isProvisional = serviceType === 'resume' &&
    configuration.resumeTypeId === 'professional' &&
    packageOption.tier !== 'basic'

  return {
    id: `${packageOption.id}:${countryCode || 'none'}`,
    valid: true,
    price: basePaise / 100,
    basePaise,
    discountPaise: 0,
    subtotalPaise: basePaise,
    taxPaise: 0,
    totalPaise: basePaise,
    hasDiscount: false,
    isProvisional,
    lines
  }
}

export function getCareerProductStartingPrice(product, countryCode = null) {
  const packages = (product?.packages || []).filter((item) =>
    item.status === 'active' &&
    item.availability === 'available' &&
    item.price > 0 &&
    (!countryCode || item.countryCode === countryCode)
  )
  const prices = packages.map((item) => item.price)
  return prices.length ? Math.min(...prices) * 100 : null
}

export function getCareerExperienceBandForLevel(experienceLevelId) {
  return experienceBandByLevel[experienceLevelId] || null
}
