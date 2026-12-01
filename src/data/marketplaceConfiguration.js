export const MARKETPLACE_AVAILABILITY = {
  DRAFT: 'draft',
  COMING_SOON: 'coming-soon',
  ENQUIRY: 'available-for-enquiry',
  PURCHASE: 'available-for-purchase',
  UNAVAILABLE: 'unavailable'
}

export const MARKETPLACE_CATEGORIES = [
  {
    id: 'source-code',
    families: ['Python Source Codes', 'AI and Machine Learning Source Codes', 'Deep Learning Source Codes', 'Android Application Source Codes', 'Website Source Codes', 'Full Stack Application Source Codes', 'IoT Source Codes', 'MATLAB Source Codes'],
    options: ['Programming language', 'Framework', 'Application type', 'Project complexity', 'Database requirements', 'Source code package', 'Setup instructions', 'Documentation', 'Installation assistance', 'Explanation session']
  },
  {
    id: 'learning-projects',
    families: ['Engineering Learning Projects', 'Diploma Learning Projects', 'AI and Machine Learning Projects', 'Android Application Projects', 'Web Development Projects', 'IoT Learning Projects', 'Electronics Learning Projects', 'MATLAB Simulation Projects'],
    options: ['Education level', 'Engineering branch', 'Technical domain', 'Project topic', 'Software or hardware-based project', 'Difficulty level', 'Required programming language', 'Documentation requirements', 'PPT requirements', 'Demonstration requirements', 'Explanation session', 'Installation assistance']
  },
  {
    id: 'documentation',
    families: ['Technical Project Reports', 'Project Documentation', 'PowerPoint Presentations', 'Project Abstracts', 'Project Synopsis', 'Technical Diagrams', 'Software Documentation', 'Report Templates', 'Business Documentation'],
    options: ['Document type', 'Academic or professional purpose', 'Subject or technical domain', 'Page count range', 'Number of slides', 'Formatting requirements', 'Institution or organization format', 'Diagram requirements', 'File format', 'Editable source file', 'Revision requirements']
  },
  {
    id: 'digital-design',
    families: ['Professional Logo Design', 'Promotional Poster Design', 'Business Banner Design', 'Business Card Design', 'Product Advertisement Design', 'Brochure Design', 'Social Media Post Design', 'Brand Identity Design'],
    options: ['Business or personal use', 'Industry', 'Design style', 'Preferred colors', 'Dimensions', 'Aspect ratio', 'Language', 'Number of design concepts', 'Number of designs', 'File format', 'Transparent background', 'Editable source file', 'Additional requirements']
  },
  {
    id: 'technical-support',
    families: ['Software Troubleshooting', 'Website Troubleshooting', 'Android Application Troubleshooting', 'Python and AI/ML Support', 'IoT and Embedded System Support', 'Database Troubleshooting', 'Development Environment Setup', 'Deployment Assistance', 'Project Explanation and Technical Guidance'],
    options: ['Technology', 'Operating system', 'Development environment', 'Issue category', 'Programming language', 'Framework', 'Problem description', 'Support method', 'Estimated complexity', 'Preferred communication method']
  },
  {
    id: 'invitations',
    families: ['Engagement Invitations', 'Wedding Invitations', 'Birthday Invitations', 'Anniversary Invitations', 'Housewarming Invitations', 'Baptism and Naming Ceremony Invitations', 'Business Event Invitations', 'Festival and Celebration Invitations'],
    options: ['Event type', 'Invitation style', 'Cultural or traditional preference', 'Language', 'Event date', 'Event time', 'Venue', 'Names and invitation wording', 'Photo requirements', 'Portrait or landscape format', 'Static or animated invitation', 'Single-page or multi-page design', 'Digital output format']
  },
  {
    id: 'creator-kits',
    families: ['YouTube Thumbnail Design', 'Instagram Reel Cover Design', 'YouTube Channel Branding', 'Social Media Post Packages', 'Channel Banner Design', 'Creator Logo Design', 'Promotional Content Design', 'Short Video Editing Services'],
    options: ['Social media platform', 'Content category', 'Content language', 'Design style', 'Aspect ratio', 'Number of designs', 'Creator branding requirements', 'Photo requirements', 'Video duration where applicable', 'Output resolution', 'Editable files']
  },
  {
    id: 'gaming',
    families: ['Gaming Logo Design', 'Gaming Thumbnail Design', 'Live Stream Overlay Design', 'Gaming Channel Banner Design', 'Starting Soon Screen', 'Be Right Back Screen', 'Stream Ending Screen', 'Gaming Creator Branding Package'],
    options: ['Game name', 'Streaming platform', 'Gaming content category', 'Visual theme', 'Color preference', 'Gamer name', 'Logo requirements', 'Facecam requirements', 'Aspect ratio', 'Static or animated assets', 'Output format', 'Number of assets', 'Branding package']
  }
]

export function getMarketplaceCategory(categoryId) {
  return MARKETPLACE_CATEGORIES.find((category) => category.id === categoryId) || null
}

export function createDraftMarketplaceProducts() {
  return MARKETPLACE_CATEGORIES.flatMap((category) =>
    category.families.map((familyName, index) => {
      const slug = `${category.id}-${familyName
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')}`

      return {
        id: `${category.id}-family-${index + 1}`,
        slug,
        name: familyName,
        categoryId: category.id,
        subcategoryId: `${category.id}-family-${index + 1}`,
        type: 'custom_service',
        status: 'draft',
        availability: MARKETPLACE_AVAILABILITY.DRAFT,
        shortDescription: 'Proposed offering; commercial availability requires owner approval.',
        description: 'This proposed product family is not an approved commercial offering. No download, price or delivery commitment is available.',
        thumbnail: null,
        countryOptions: [],
        packages: [],
        featured: false,
        tags: [],
        searchTerms: [familyName, category.id],
        configurationOptions: category.options,
        requirements: ['Discuss approved scope and customer requirements with Tech in Air.'],
        usageLicense: 'Licensing and usage terms require approval before publication.',
        createdAt: ''
      }
    })
  )
}
