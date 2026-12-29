export const ourProducts = [
  {
    id: 'tech-tools',
    name: 'Tech Tools',
    slug: 'tech-tools',
    category: 'Productivity & Utilities',
    brand: 'A product by Tech in Air',
    tagline: '320 Online Tools. One Powerful Workspace.',
    shortDescription:
      'Tech Tools brings 320 online PDF, image, document, media, developer, business and everyday utility tools across 12 categories.',
    detailedDescription:
      'Tech Tools by Tech in Air is a premium online productivity platform with 320 tools across 12 categories. It helps students, professionals, developers, businesses and everyday users complete PDF, image, document, media, education, finance and utility tasks from one convenient platform.',
    logoPath: '/Images/our-products/tech-tools-logo.png',
    brandColors: ['#7c3aed', '#db2777', '#f97316'],
    status: 'Launched',
    releaseLabel: 'Launched - Maintenance',
    maintenance: true,
    features: [
      { name: 'PDF Tools', availability: 'available' },
      { name: 'Image Tools', availability: 'available' },
      { name: 'Document Tools', availability: 'available' },
      { name: 'Media Tools', availability: 'available' },
      { name: 'Developer Tools', availability: 'available' },
      { name: 'Education Tools', availability: 'available' },
      { name: 'Business Tools', availability: 'available' },
      { name: 'Banking Tools', availability: 'available' },
      { name: 'Stock & Market Tools', availability: 'available' },
      { name: 'SEO Tools', availability: 'available' },
      { name: 'Health Tools', availability: 'available' },
      { name: 'Utility Tools', availability: 'available' },
    ],
    toolCount: 320,
    categoryCount: 12,
    pricing: [
      { name: 'Free', price: '₹0', period: '/month', tools: '209 accessible tools', featured: false },
      { name: 'Plus', price: '₹99', period: '/month', tools: '302 accessible tools', featured: true },
      { name: 'Pro', price: '₹199', period: '/month', tools: '320 accessible tools', featured: false },
    ],
    officialWebsiteUrl: 'https://tech-tools.tech-in-air24.workers.dev/',
    externalLaunchEnabled: true,
    screenshots: [],
    promotionalVideoUrl: null,
    trailerUrl: null,
    displayOrder: 1,
  },
  {
    id: 'air-motion-ai',
    name: 'Air Motion AI',
    slug: 'air-motion-ai',
    category: 'Artificial Intelligence & Creative Media',
    brand: 'Powered by Tech in Air',
    tagline: 'Transform Imagination into Motion.',
    shortDescription:
      'An AI-powered creative media platform for transforming ideas, text and images into engaging digital content.',
    detailedDescription:
      'Air Motion AI is an AI-powered creative media platform designed to help users transform ideas, text and images into engaging digital content.',
    logoPath: '/Images/our-products/air-motion-ai-logo.webp',
    brandColors: ['#22d3ee', '#2563eb', '#7c3aed'],
    status: 'Launched',
    releaseLabel: 'Launched',
    features: [
      { name: 'Text-to-Image', availability: 'available' },
      { name: 'Video Merge', availability: 'available' },
      { name: 'Watermark Utility', availability: 'available' },
    ],
    officialWebsiteUrl: 'https://air-motion-ai.tech-in-air24.workers.dev/',
    externalLaunchEnabled: true,
    screenshots: [],
    promotionalVideoUrl: null,
    trailerUrl: null,
    displayOrder: 2,
  },
  {
    id: 'night-shift-3am',
    name: 'Night Shift: 3 AM',
    slug: 'night-shift-3am',
    category: 'Original Gaming',
    brand: 'An original game by Tech in Air',
    tagline: 'Not Every Night Ends at Sunrise.',
    shortDescription:
      'An atmospheric horror survival experience set at the mysterious Blackwood Research Centre.',
    detailedDescription:
      'Enter the mysterious Blackwood Research Centre in an atmospheric horror survival experience. Discover the secrets surrounding Project Echo as the mystery unfolds.',
    logoPath: '/Images/our-products/night-shift-3am-logo.webp',
    brandColors: ['#09090b', '#991b1b', '#27272a'],
    status: 'Under Development',
    releaseLabel: 'Under development',
    features: [
      { name: 'First-person psychological horror', availability: 'planned' },
      { name: 'Story-driven survival experience', availability: 'planned' },
      { name: 'Immersive 3D environments', availability: 'planned' },
      { name: 'Single-player gameplay', availability: 'planned' },
      { name: 'Offline gameplay', availability: 'planned' },
      { name: 'Android mobile gaming', availability: 'planned' },
    ],
    officialWebsiteUrl: null,
    screenshots: [],
    promotionalVideoUrl: null,
    trailerUrl: null,
    displayOrder: 3,
  },
]

export const ourProductsSummary = {
  total: ourProducts.length,
  launched: ourProducts.filter((product) => product.status === 'Launched').length,
  inDevelopment: ourProducts.filter((product) => product.status === 'Under Development').length,
}

export function getOurProductBySlug(slug) {
  return ourProducts.find((product) => product.slug === slug)
}
