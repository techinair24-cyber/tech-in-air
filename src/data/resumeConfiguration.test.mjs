import assert from 'node:assert/strict'
import test from 'node:test'

import {
  RESUME_ADD_ONS,
  RESUME_EMPLOYMENT_SECTORS,
  RESUME_EXPERIENCE_LEVELS,
  RESUME_TYPES,
  RESUME_INDUSTRIES,
  RESUME_JOB_ROLES,
  RESUME_PACKAGES,
  RESUME_CONFIGURATION_PRICING,
  RESUME_REQUIREMENTS_SCHEMA,
  getIndustriesForSector,
  getRolesForIndustry,
  getUniqueJobRoleCount,
  getExperienceLevelsForResumeType,
  getResumeTypeForExperienceLevel,
  resetResumeTypeDependentSelections,
  getResumeConfigurationPricing
} from './resumeConfiguration.js'

test('provides complete resume catalogue sections and dependent selections', () => {
  assert.equal(RESUME_EMPLOYMENT_SECTORS.length, 8)
  assert.equal(RESUME_EXPERIENCE_LEVELS.length, 12)
  assert.equal(RESUME_TYPES.length, 2)
  assert.equal(RESUME_PACKAGES.length, 8)
  assert.equal(RESUME_ADD_ONS.length, 10)
  assert.equal(RESUME_INDUSTRIES.length, 15)
  assert.equal(getUniqueJobRoleCount(), RESUME_JOB_ROLES.length)
  assert.ok(RESUME_JOB_ROLES.some((role) => role.name === 'Game Tester'))
  assert.ok(RESUME_JOB_ROLES.some((role) => role.name === 'Software Developer'))
  assert.ok(RESUME_JOB_ROLES.some((role) => role.name === 'Food Technologist'))

  assert.ok(getIndustriesForSector('it-technology').length >= 4)
  assert.ok(getRolesForIndustry('qa-testing').some((role) => role.name === 'QA Engineer'))
  assert.equal(getRolesForIndustry('other').length, 0)
})

test('resume types filter the existing experience levels without changing their identifiers', () => {
  const fresherLevels = getExperienceLevelsForResumeType('fresher')
  const professionalLevels = getExperienceLevelsForResumeType('professional')

  assert.deepEqual(
    fresherLevels.map((level) => level.id),
    [
      'student-internship',
      'diploma-fresher',
      'graduate-fresher',
      'postgraduate-fresher',
      'entry-0-1'
    ]
  )
  assert.deepEqual(
    professionalLevels.map((level) => level.id),
    [
      'junior-1-3',
      'mid-3-5',
      'experienced-5-10',
      'senior-10-plus',
      'manager-leadership',
      'career-change',
      'career-restart'
    ]
  )
  assert.equal(getResumeTypeForExperienceLevel('graduate-fresher'), 'fresher')
  assert.equal(getResumeTypeForExperienceLevel('career-change'), 'professional')
  assert.equal(getResumeTypeForExperienceLevel('unknown'), null)
})

test('changing resume type clears incompatible experience, package and add-on selections', () => {
  assert.deepEqual(resetResumeTypeDependentSelections('professional'), {
    resumeTypeId: 'professional',
    experienceLevelId: null,
    packageId: null,
    addOnIds: []
  })
})

test('keeps add-ons unpublished and exposes the future requirements schema', () => {
  assert.ok(RESUME_ADD_ONS.every((addOn) => addOn.status === 'draft'))
  assert.deepEqual(
    RESUME_REQUIREMENTS_SCHEMA.map((field) => field.id),
    [
      'target-job-role',
      'education',
      'experience',
      'skills',
      'certifications',
      'projects',
      'existing-resume',
      'instructions'
    ]
  )
})

test('requires a published exact resume configuration price and keeps the catalogue unpriced pending approval', () => {
  const configuration = {
    resumeTypeId: 'fresher',
    countryCode: 'india',
    sectorId: 'it-technology',
    industryId: 'software-it',
    jobRoleId: 'software-it-software-developer',
    experienceLevelId: 'graduate-fresher',
    packageId: 'india-basic-resume'
  }
  const rule = {
    id: 'approved-config',
    ...configuration,
    status: 'published',
    availability: 'available',
    price: 99,
    salePrice: null
  }
  const professionalConfiguration = {
    ...configuration,
    resumeTypeId: 'professional',
    experienceLevelId: 'experienced-5-10'
  }
  const professionalRule = {
    ...rule,
    id: 'approved-professional-config',
    ...professionalConfiguration
  }

  assert.equal(RESUME_CONFIGURATION_PRICING.length, 0)
  assert.equal(getResumeConfigurationPricing(configuration), null)
  assert.equal(getResumeConfigurationPricing(configuration, [rule]), rule)
  assert.equal(
    getResumeConfigurationPricing(professionalConfiguration, [
      rule,
      professionalRule
    ]),
    professionalRule
  )
  assert.equal(
    getResumeConfigurationPricing(
      { ...configuration, resumeTypeId: 'professional' },
      [rule]
    ),
    null
  )
  assert.equal(
    getResumeConfigurationPricing(
      { ...configuration, resumeTypeId: null },
      [rule]
    ),
    null
  )
  assert.equal(
    getResumeConfigurationPricing(
      { ...configuration, experienceLevelId: 'mid-3-5' },
      [rule]
    ),
    null
  )
  assert.equal(
    getResumeConfigurationPricing(
      configuration,
      [{ ...rule, status: 'draft' }]
    ),
    null
  )
})
