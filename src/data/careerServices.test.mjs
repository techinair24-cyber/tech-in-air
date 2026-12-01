import assert from 'node:assert/strict'
import test from 'node:test'

import { storeProducts } from './storeProducts.js'
import { getCareerConfigurationPricing } from './careerServices.js'

function getProduct(slug) {
  const product = storeProducts.find((item) => item.slug === slug)
  assert.ok(product, `Expected career product ${slug}`)
  return product
}

const resumeBase = {
  countryCode: 'india',
  sectorId: 'it-technology',
  industryId: 'software-it',
  jobRoleId: 'software-it-software-developer',
  experienceLevelId: 'graduate-fresher',
  resumeTypeId: 'fresher'
}

test('calculates career resume package and professional experience bands', () => {
  const resume = getProduct('fresher-resume')
  const fresher = getCareerConfigurationPricing(resume, {
    ...resumeBase,
    packageId: 'india-basic-resume'
  })
  assert.equal(fresher.totalPaise, 9900)

  const professionalConfig = {
    ...resumeBase,
    resumeTypeId: 'professional',
    experienceLevelId: 'junior-1-3',
    packageId: 'professional-india-basic-resume'
  }
  assert.equal(
    getCareerConfigurationPricing(resume, professionalConfig).totalPaise,
    24900
  )
  const atsPrice = getCareerConfigurationPricing(resume, {
    ...professionalConfig,
    packageId: 'professional-india-ats-resume'
  })
  assert.equal(atsPrice.totalPaise, 34900)
  assert.equal(atsPrice.isProvisional, true)
  assert.equal(
    getCareerConfigurationPricing(resume, {
      ...professionalConfig,
      experienceLevelId: 'experienced-5-10',
      packageId: 'professional-india-ats-resume'
    }).totalPaise,
    39900
  )
  assert.equal(
    getCareerConfigurationPricing(resume, {
      ...professionalConfig,
      experienceLevelId: 'manager-leadership'
    }).totalPaise,
    34900
  )
})

test('requires a selected band for career change and restart and charges it once', () => {
  const resume = getProduct('fresher-resume')
  const transition = {
    ...resumeBase,
    resumeTypeId: 'professional',
    experienceLevelId: 'career-change',
    packageId: 'professional-india-basic-resume'
  }
  assert.equal(getCareerConfigurationPricing(resume, transition), null)

  const priced = getCareerConfigurationPricing(resume, {
    ...transition,
    configuration: { experienceBandId: 'professional-above-5' }
  })
  assert.equal(priced.totalPaise, 29900)
  assert.equal(
    priced.lines.filter((line) => line.label === 'Above 5 years experience').length,
    1
  )
})

test('applies complete-package LinkedIn setup, market and experience pricing', () => {
  const complete = getProduct('complete-career-package')
  const base = {
    ...resumeBase,
    packageId: 'india-complete-career-fresher',
    configuration: { linkedinServiceOption: 'complete-setup' }
  }
  const price = getCareerConfigurationPricing(complete, base)
  assert.equal(price.totalPaise, 59900)

  const professionalGermany = getCareerConfigurationPricing(complete, {
    ...base,
    countryCode: 'germany',
    resumeTypeId: 'professional',
    experienceLevelId: 'experienced-5-10',
    packageId: 'germany-complete-career-professional',
    configuration: {
      linkedinServiceOption: 'complete-setup'
    }
  })
  assert.equal(professionalGermany.totalPaise, 89900)
})

test('prices LinkedIn setup separately by market and customer type', () => {
  const linkedin = getProduct('linkedin-profile-services')
  const professionalUsSetup = getCareerConfigurationPricing(linkedin, {
    countryCode: 'usa',
    resumeTypeId: 'professional',
    packageId: 'usa-linkedin-complete-setup-professional',
    configuration: { linkedinServiceOption: 'complete-setup' }
  })
  assert.equal(professionalUsSetup.totalPaise, 79900)

  const optimization = getCareerConfigurationPricing(linkedin, {
    countryCode: 'germany',
    packageId: 'germany-linkedin-optimization',
    configuration: { linkedinServiceOption: 'optimization' }
  })
  assert.equal(optimization.totalPaise, 29900)
})

test('prices fixed resume services and requires role and country conversion details', () => {
  const updates = getProduct('resume-review-update-services')
  const packageFor = (serviceId) => `career-update-${serviceId}`

  assert.equal(getCareerConfigurationPricing(updates, {
    packageId: packageFor('resume-review'),
    configuration: { serviceId: 'resume-review' }
  }).totalPaise, 4900)

  assert.equal(getCareerConfigurationPricing(updates, {
    packageId: packageFor('job-role-change-professional'),
    configuration: { serviceId: 'job-role-change-professional' }
  }), null)

  assert.equal(getCareerConfigurationPricing(updates, {
    packageId: packageFor('job-role-change-professional'),
    configuration: {
      serviceId: 'job-role-change-professional',
      targetRole: 'Product Manager'
    }
  }).totalPaise, 19900)

  assert.equal(getCareerConfigurationPricing(updates, {
    packageId: packageFor('resume-country-conversion'),
    configuration: {
      serviceId: 'resume-country-conversion',
      sourceCountryCode: 'india',
      targetCountryCode: 'india'
    }
  }), null)

  assert.equal(getCareerConfigurationPricing(updates, {
    packageId: packageFor('resume-country-conversion'),
    configuration: {
      serviceId: 'resume-country-conversion',
      sourceCountryCode: 'india',
      targetCountryCode: 'usa'
    }
  }).totalPaise, 14900)
})

test('calculates optional resume add-ons and priority delivery without duplicate charges', () => {
  const resume = getProduct('fresher-resume')
  const price = getCareerConfigurationPricing(resume, {
    ...resumeBase,
    packageId: 'india-basic-resume',
    addOnIds: [
      'cover-letter',
      'cover-letter',
      'additional-job-role-fresher',
      'additional-country-version'
    ],
    configuration: {
      additionalJobRole: 'QA Engineer',
      additionalCountryCode: 'usa',
      deliverySpeed: 'priority'
    }
  })
  assert.equal(price.totalPaise, 54500)
  assert.equal(
    price.lines.filter((line) => line.label === 'Priority delivery').length,
    1
  )
  assert.equal(
    price.lines.filter((line) => line.label === 'Cover Letter').length,
    1
  )
  assert.equal(getCareerConfigurationPricing(resume, {
    ...resumeBase,
    packageId: 'india-basic-resume',
    addOnIds: ['additional-country-version'],
    configuration: { additionalCountryCode: 'india' }
  }), null)

  const complete = getProduct('complete-career-package')
  assert.equal(getCareerConfigurationPricing(complete, {
    ...resumeBase,
    packageId: 'india-complete-career-fresher',
    addOnIds: ['cover-letter'],
    configuration: { linkedinServiceOption: 'optimization' }
  }), null)
})
