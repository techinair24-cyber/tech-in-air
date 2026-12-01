import { toStorePaise } from '../lib/storePricing.js'

export const RESUME_EMPLOYMENT_SECTORS = [
  { id: 'it-technology', name: 'IT and Technology' },
  { id: 'non-it', name: 'Non-IT' },
  { id: 'core-engineering', name: 'Core Engineering' },
  { id: 'healthcare-life-sciences', name: 'Healthcare and Life Sciences' },
  { id: 'business-management', name: 'Business and Management' },
  { id: 'creative-media', name: 'Creative and Media' },
  { id: 'education-research', name: 'Education and Research' },
  { id: 'other-professional-services', name: 'Other Professional Services' }
]

export const RESUME_TYPES = [
  {
    id: 'fresher',
    name: 'Fresher Resume',
    description: 'For students, diploma holders, graduates, postgraduates and first-time job seekers.'
  },
  {
    id: 'professional',
    name: 'Professional Resume',
    description: 'For experienced employees, senior professionals, managers and career transition applicants.'
  }
]

export const RESUME_INDUSTRIES = [
  { id: 'software-it', sectorId: 'it-technology', name: 'Software Development and Information Technology' },
  { id: 'qa-testing', sectorId: 'it-technology', name: 'Software Quality Assurance and Testing' },
  { id: 'ai-data', sectorId: 'it-technology', name: 'Artificial Intelligence and Data Science' },
  { id: 'cloud-cyber-infra', sectorId: 'it-technology', name: 'Cloud, Cybersecurity and Infrastructure' },
  { id: 'bpo-kpo', sectorId: 'non-it', name: 'BPO, KPO and Customer Support' },
  { id: 'core-engineering', sectorId: 'core-engineering', name: 'Core Engineering' },
  { id: 'finance-accounting-banking', sectorId: 'business-management', name: 'Finance, Accounting and Banking' },
  { id: 'hr-administration', sectorId: 'business-management', name: 'Human Resources and Administration' },
  { id: 'sales-marketing', sectorId: 'business-management', name: 'Sales and Marketing' },
  { id: 'healthcare-food-life', sectorId: 'healthcare-life-sciences', name: 'Healthcare, Food Science and Life Sciences' },
  { id: 'logistics-supply-manufacturing', sectorId: 'core-engineering', name: 'Logistics, Supply Chain and Manufacturing' },
  { id: 'creative-design-media', sectorId: 'creative-media', name: 'Creative, Design and Media' },
  { id: 'education-research', sectorId: 'education-research', name: 'Education and Research' },
  { id: 'hospitality-retail-services', sectorId: 'non-it', name: 'Hospitality, Retail and General Services' },
  { id: 'other', sectorId: 'other-professional-services', name: 'Other Job Roles' }
]

export const RESUME_JOB_ROLES = [
  ['software-it', ['Software Developer','Software Engineer','Frontend Developer','Backend Developer','Full Stack Developer','Java Developer','Python Developer','.NET Developer','Android Developer','iOS Developer','Flutter Developer','Web Developer','Embedded Software Developer','Database Administrator','IT Support Engineer','System Administrator','Network Engineer']],
  ['qa-testing', ['Manual Tester','QA Engineer','Software Tester','Automation Tester','Game Tester','Mobile Application Tester','Web Application Tester','API Tester','Performance Tester','Quality Assurance Analyst','Software Development Engineer in Test']],
  ['ai-data', ['AI Engineer','Machine Learning Engineer','Data Scientist','Data Analyst','Business Intelligence Analyst','Data Engineer','Computer Vision Engineer','NLP Engineer','Generative AI Engineer','AI Research Assistant']],
  ['cloud-cyber-infra', ['Cloud Engineer','DevOps Engineer','Cybersecurity Analyst','Security Engineer','Network Administrator','Technical Support Engineer','Site Reliability Engineer']],
  ['bpo-kpo', ['International Voice Process','Domestic Voice Process','Non-Voice Process','Customer Support Executive','Customer Service Representative','Chat Support Executive','Email Support Executive','Technical Support Executive','Back Office Executive','Data Entry Operator','Process Associate','KPO Analyst','BPO Team Leader']],
  ['core-engineering', ['Mechanical Engineer','Civil Engineer','Electrical Engineer','Electronics Engineer','Electronics and Communication Engineer','Automobile Engineer','Production Engineer','Manufacturing Engineer','Industrial Engineer','Instrumentation Engineer','Mechatronics Engineer','Maintenance Engineer','CAD Design Engineer','Diploma Engineer','Technician']],
  ['finance-accounting-banking', ['Accountant','Accounts Executive','Financial Analyst','Banking Executive','Audit Assistant','Tax Assistant','Payroll Executive','Insurance Executive','Finance Executive']],
  ['hr-administration', ['HR Executive','HR Recruiter','Talent Acquisition Specialist','Administration Executive','Office Administrator','Operations Executive','Executive Assistant','Receptionist']],
  ['sales-marketing', ['Sales Executive','Business Development Executive','Marketing Executive','Digital Marketing Executive','SEO Specialist','Social Media Manager','Account Manager','Retail Sales Executive']],
  ['healthcare-food-life', ['Healthcare Professional','Nurse','Pharmacist','Laboratory Technician','Medical Laboratory Technologist','Food Technologist','Food Scientist','Food Quality Assurance Executive','Food Safety Executive','Microbiologist','Biotechnology Professional','Nutrition Professional','Research Assistant']],
  ['logistics-supply-manufacturing', ['Logistics Executive','Supply Chain Executive','Warehouse Executive','Procurement Executive','Inventory Controller','Production Supervisor','Quality Control Executive']],
  ['creative-design-media', ['Graphic Designer','UI/UX Designer','Video Editor','Animator','3D Artist','Content Creator','Content Writer','Photographer','Game Designer','Game Developer']],
  ['education-research', ['Teacher','Lecturer','Academic Researcher','Research Assistant','Academic Coordinator','Trainer']],
  ['hospitality-retail-services', ['Hotel Management Professional','Front Office Executive','Retail Associate','Store Manager','Hospitality Executive','General Office Assistant']]
].flatMap(([industryId, names]) => names.map((name) => ({
  id: `${industryId}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}`,
  industryId,
  name
})))

export const RESUME_EXPERIENCE_LEVELS = [
  { id: 'student-internship', name: 'Student / Internship', groupId: 'fresher', groupName: 'Students & freshers', resumeTypeId: 'fresher' },
  { id: 'diploma-fresher', name: 'Diploma Fresher', groupId: 'fresher', groupName: 'Students & freshers', resumeTypeId: 'fresher' },
  { id: 'graduate-fresher', name: 'Graduate Fresher', groupId: 'fresher', groupName: 'Students & freshers', resumeTypeId: 'fresher' },
  { id: 'postgraduate-fresher', name: 'Postgraduate Fresher', groupId: 'fresher', groupName: 'Students & freshers', resumeTypeId: 'fresher' },
  { id: 'entry-0-1', name: 'Entry Level: 0–1 year', groupId: 'fresher', groupName: 'Students & freshers', resumeTypeId: 'fresher' },
  { id: 'junior-1-3', name: 'Junior Professional: 1–3 years', groupId: 'professional', groupName: 'Professionals', resumeTypeId: 'professional' },
  { id: 'mid-3-5', name: 'Mid-Level Professional: 3–5 years', groupId: 'professional', groupName: 'Professionals', resumeTypeId: 'professional' },
  { id: 'experienced-5-10', name: 'Experienced Professional: 5–10 years', groupId: 'professional', groupName: 'Professionals', resumeTypeId: 'professional' },
  { id: 'senior-10-plus', name: 'Senior Professional: 10+ years', groupId: 'leadership', groupName: 'Senior & leadership', resumeTypeId: 'professional' },
  { id: 'manager-leadership', name: 'Manager / Leadership', groupId: 'leadership', groupName: 'Senior & leadership', resumeTypeId: 'professional' },
  { id: 'career-change', name: 'Career Change', groupId: 'transition', groupName: 'Career transitions', resumeTypeId: 'professional' },
  { id: 'career-restart', name: 'Career Restart', groupId: 'transition', groupName: 'Career transitions', resumeTypeId: 'professional' }
]

export function getResumeTypeForExperienceLevel(experienceLevelId) {
  return RESUME_EXPERIENCE_LEVELS.find(
    (level) => level.id === experienceLevelId
  )?.resumeTypeId || null
}

export function getExperienceLevelsForResumeType(resumeTypeId) {
  return RESUME_EXPERIENCE_LEVELS.filter(
    (level) => level.resumeTypeId === resumeTypeId
  )
}

export function resetResumeTypeDependentSelections(resumeTypeId) {
  return {
    resumeTypeId,
    experienceLevelId: null,
    packageId: null,
    addOnIds: []
  }
}

export const RESUME_PACKAGES = [
  { id: 'basic-resume', name: 'Basic Resume' },
  { id: 'ats-friendly-resume', name: 'ATS-Friendly Resume' },
  { id: 'premium-professional-resume', name: 'Premium Professional Resume' },
  { id: 'executive-resume', name: 'Executive Resume' },
  { id: 'complete-career-package', name: 'Complete Career Package' },
  { id: 'resume-update', name: 'Resume Update' },
  { id: 'resume-review', name: 'Resume Review' },
  { id: 'cover-letter', name: 'Cover Letter' }
]

export const RESUME_ADD_ONS = [
  { id: 'cover-letter', name: 'Cover Letter', status: 'draft' },
  { id: 'linkedin-profile-content', name: 'LinkedIn Profile Content', status: 'draft' },
  { id: 'resume-review', name: 'Resume Review', status: 'draft' },
  { id: 'resume-update', name: 'Resume Update', status: 'draft' },
  { id: 'additional-resume-version', name: 'Additional Resume Version', status: 'draft' },
  { id: 'additional-job-role-version', name: 'Additional Job Role Version', status: 'draft' },
  { id: 'additional-country-version', name: 'Additional Country Version', status: 'draft' },
  { id: 'editable-document-format', name: 'Editable Document Format', status: 'draft' },
  { id: 'portfolio-content-assistance', name: 'Portfolio Content Assistance', status: 'draft' },
  { id: 'priority-delivery', name: 'Priority Delivery', status: 'draft' }
]

export const RESUME_CONFIGURATION_PRICING = []

export function getResumeConfigurationPricing(
  configuration,
  rules = RESUME_CONFIGURATION_PRICING
) {
  if (
    !configuration?.resumeTypeId ||
    !configuration?.countryCode ||
    !configuration?.sectorId ||
    !configuration?.industryId ||
    (!configuration?.jobRoleId && !configuration?.otherJobRole?.trim()) ||
    !configuration?.experienceLevelId ||
    getResumeTypeForExperienceLevel(configuration.experienceLevelId) !==
      configuration.resumeTypeId ||
    !configuration?.packageId
  ) {
    return null
  }

  return rules.find((rule) =>
    rule.status === 'published' &&
    rule.availability === 'available' &&
    rule.resumeTypeId === configuration.resumeTypeId &&
    rule.countryCode === configuration.countryCode &&
    rule.sectorId === configuration.sectorId &&
    rule.industryId === configuration.industryId &&
    (rule.jobRoleId || null) === (configuration.jobRoleId || null) &&
    (rule.otherJobRole || null) === (configuration.otherJobRole?.trim() || null) &&
    rule.experienceLevelId === configuration.experienceLevelId &&
    rule.packageId === configuration.packageId &&
    JSON.stringify([...(rule.addOnIds || [])].sort()) ===
      JSON.stringify([...(configuration.addOnIds || [])].sort()) &&
    toStorePaise(rule.price) !== null &&
    toStorePaise(rule.price) > 0
  ) || null
}

export const RESUME_REQUIREMENTS_SCHEMA = [
  { id: 'target-job-role', label: 'Target job role', type: 'text', required: true },
  { id: 'education', label: 'Educational background', type: 'textarea', required: false },
  { id: 'experience', label: 'Work experience', type: 'textarea', required: false },
  { id: 'skills', label: 'Skills', type: 'textarea', required: false },
  { id: 'certifications', label: 'Certifications', type: 'textarea', required: false },
  { id: 'projects', label: 'Projects', type: 'textarea', required: false },
  { id: 'existing-resume', label: 'Existing resume availability', type: 'select', options: ['No existing resume', 'Have an existing resume', 'Prefer not to share'] },
  { id: 'instructions', label: 'Additional instructions', type: 'textarea', required: false }
]

export function getIndustriesForSector(sectorId) {
  return RESUME_INDUSTRIES.filter((industry) => industry.sectorId === sectorId)
}

export function getRolesForIndustry(industryId) {
  return industryId === 'other'
    ? []
    : RESUME_JOB_ROLES.filter((role) => role.industryId === industryId)
}

export function getUniqueJobRoleCount() {
  return RESUME_JOB_ROLES.length
}

