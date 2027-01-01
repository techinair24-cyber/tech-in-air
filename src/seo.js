import projects from './data/projects'

export const SITE_URL = 'https://tech-in-air.vercel.app'
export const LOGO_URL = `${SITE_URL}/Logo/Tech%20in%20Air%20Logo.png`

const routeMetadata = {
  '/': {
    title: 'Tech In Air | AI, Software & Digital Solutions',
    description: 'Tech In Air provides AI, software development, web development, Android applications, academic projects and digital business solutions.',
  },
  '/about': {
    title: 'About Tech in Air | Independent Technology Initiative',
    description: 'Learn about Tech in Air, an independent technology initiative founded in 2026 to create practical digital solutions through creativity, engineering and innovation.',
  },
  '/services': {
    title: 'Tech in Air Services | Software, AI/ML, IoT & Embedded Systems',
    description: 'Explore Tech in Air project development, project explanation, documentation, demonstrations and hardware setup support for technology projects.',
  },
  '/reviews': {
    title: 'Customer Reviews | Tech In Air',
    description: 'Read approved customer experiences and share feedback about working with Tech In Air.',
  },
  '/business-solutions': {
    title: 'Business Digital Solutions | Websites, Apps & Automation | Tech In Air',
    description: 'Explore affordable Tech In Air digital services for websites, portfolios, e-commerce, Android apps, business automation and website maintenance.',
  },
  '/business-solutions/business-website': {
    title: 'Business Website Development | Tech In Air',
    description: 'Professional responsive business and shop websites with WhatsApp integration, enquiry forms and deployment assistance from Tech In Air.',
  },
  '/business-solutions/portfolio-website': {
    title: 'Portfolio Website Development | Tech In Air',
    description: 'Responsive portfolio websites for students, freelancers, designers, photographers and professionals, with project showcase and contact sections.',
  },
  '/business-solutions/ecommerce': {
    title: 'E-Commerce Website Development | Tech In Air',
    description: 'Explore WhatsApp catalogue, shopping store and advanced e-commerce website packages for product-based businesses.',
  },
  '/business-solutions/android-development': {
    title: 'Android Application Development | Tech In Air',
    description: 'Custom Android applications for businesses and startups, including branded apps, authentication, database integrations and APK or AAB delivery.',
  },
  '/business-solutions/business-automation': {
    title: 'Business Automation Solutions | Tech In Air',
    description: 'Workflow automation, reporting, notifications and integration solutions designed to reduce repetitive business work.',
  },
  '/business-solutions/website-maintenance': {
    title: 'Website Maintenance Services | Tech In Air',
    description: 'Website health checks, content updates, monitoring and technical support for Tech In Air and compatible third-party websites.',
  },
  '/business-solutions/quotation': {
    title: 'Request a Digital Project Quotation | Tech In Air',
    description: 'Select a business digital service and package, review requirements and prepare an enquiry for Tech In Air via WhatsApp.',
  },
  '/projects': {
    title: 'Tech in Air Projects | Software, AI/ML, IoT & Embedded Systems',
    description: 'Explore Tech in Air projects across Software, AI/ML, IoT, Android and Embedded Systems, with project details and technologies.',
  },
  '/products': {
    title: 'Our Products | Tech in Air',
    description: 'Explore Tech Tools, Air Motion AI, Air Business and Night Shift 3AM from Tech in Air.',
  },
  '/products/air-business': {
    title: 'Air Business | Android Business Management App',
    description: 'Air Business is an Android app for managing billing, inventory, customers and everyday business operations.',
    image: `${SITE_URL}/Images/our-products/air-business-logo.png`,
  },
  '/products/tech-tools': {
    title: 'Tech Tools | 320 Online Tools by Tech in Air',
    description: 'Explore 320 Tech Tools across 12 categories for PDF, image, document, media, developer, education, business, banking, stock, SEO, health and everyday utility tasks.',
    image: `${SITE_URL}/Images/our-products/tech-tools-logo.png`,
  },
  '/products/air-motion-ai': {
    title: 'Air Motion AI | Launched AI Creative Media Platform',
    description: 'Create images with Text-to-Image, combine clips with Video Merge, and add or edit watermarks on media you are authorized to use.',
    image: `${SITE_URL}/Images/our-products/air-motion-ai-logo.webp`,
  },
  '/products/night-shift-3am': {
    title: 'Night Shift 3AM | Psychological Horror Game by Tech In Air',
    description: 'Explore Night Shift 3AM, a psychological horror game in development for Android at Blackwood Research Centre.',
    image: `${SITE_URL}/Images/our-products/night-shift-3am-logo.webp`,
  },
  '/process': {
    title: 'Tech in Air Project Process | From Idea to Implementation',
    description: 'See how Tech in Air discusses requirements, plans and develops projects, tests demonstrations, and provides documentation support.',
  },
  '/contact': {
    title: 'Contact Tech in Air | Project Enquiries',
    description: 'Contact Tech in Air in Bangalore to discuss a project idea, requirements or technology challenge by email, WhatsApp or Instagram.',
  },
  '/privacy-policy': {
    title: 'Privacy Policy | Tech in Air',
    description: 'Read how Tech in Air handles information shared through website visits, project enquiries and customer review submissions.',
  },
  '/terms-and-conditions': {
    title: 'Terms & Conditions | Tech in Air',
    description: 'Review the terms for using the Tech in Air website and for project development, technical explanation, documentation and related services.',
  },
  '/no-refund-cancellation-policy': {
    title: 'No Refund and Cancellation Policy | Tech in Air',
    description: 'Review Tech in Air Store cancellation and refund terms for digital products and customized services, subject to applicable law.',
  },
}

export function normalizePathname(pathname) {
  const normalized = pathname.replace(/\/+$/, '')
  return normalized || '/'
}

export function getPublicSeoPaths() {
  return [
    ...Object.keys(routeMetadata),
    ...projects.map((project) => `/projects/${project.id}`),
  ]
}

export function getSeoMetadata(pathname) {
  const path = normalizePathname(pathname)
  let metadata = routeMetadata[path]

  if (!metadata) {
    const projectMatch = path.match(/^\/projects\/(\d+)$/)
    if (projectMatch) {
      const project = projects.find((item) => String(item.id) === projectMatch[1])
      if (project) {
        metadata = {
          title: `${project.title} | Tech in Air`,
          description: `Explore ${project.title} by Tech in Air. ${project.description}`,
        }
      }
    }
  }

  if (!metadata) return null

  const url = `${SITE_URL}${path === '/' ? '/' : path}`
  return { ...metadata, url, image: metadata.image || LOGO_URL }
}

function escapeHtml(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

export function renderSeoHead(metadata) {
  const title = escapeHtml(metadata.title)
  const description = escapeHtml(metadata.description)
  const url = escapeHtml(metadata.url)
  const image = escapeHtml(metadata.image)
  const imageAlt = metadata.image.includes('tech-tools-logo')
    ? 'Tech Tools official logo'
    : metadata.image.includes('air-motion-ai-logo')
      ? 'Air Motion AI official logo'
      : metadata.image.includes('air-business-logo')
        ? 'Air Business official logo'
        : metadata.image.includes('night-shift-3am-logo')
          ? 'Night Shift 3AM official game logo'
          : 'Tech in Air logo'

  const tags = [
    `<title>${title}</title>`,
    `<meta name="description" content="${description}" />`,
    `<link rel="canonical" href="${url}" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${description}" />`,
    '<meta property="og:type" content="website" />',
    '<meta property="og:site_name" content="Tech in Air" />',
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${image}" />`,
    `<meta property="og:image:alt" content="${imageAlt}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    `<meta name="twitter:title" content="${title}" />`,
    `<meta name="twitter:description" content="${description}" />`,
    `<meta name="twitter:image" content="${image}" />`,
    `<meta name="twitter:image:alt" content="${imageAlt}" />`,
  ]

  if (metadata.url.endsWith('/about')) {
    tags.push(`<script type="application/ld+json" data-tech-in-air-jsonld="true">${JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Organization',
          '@id': `${SITE_URL}/#organization`,
          name: 'Tech in Air',
          url: `${SITE_URL}/`,
          foundingDate: '2026-08',
          logo: { '@type': 'ImageObject', url: LOGO_URL },
          founder: { '@type': 'Person', '@id': `${SITE_URL}/#founder`, name: 'Tibin P Samuel', jobTitle: 'Founder & Developer' },
        },
        {
          '@type': 'AboutPage',
          '@id': `${metadata.url}#about`,
          url: metadata.url,
          name: 'About Tech in Air',
          isPartOf: { '@id': `${SITE_URL}/#website` },
          about: { '@id': `${SITE_URL}/#organization` },
          mainEntity: { '@id': `${SITE_URL}/#organization` },
        },
        {
          '@type': 'Person',
          '@id': `${SITE_URL}/#founder`,
          name: 'Tibin P Samuel',
          jobTitle: 'Founder & Developer',
          worksFor: { '@id': `${SITE_URL}/#organization` },
        },
      ],
    })}</script>`)
  }

  return tags.join('\n    ')
}
