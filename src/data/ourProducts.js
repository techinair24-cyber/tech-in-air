export const ourProducts = [
  {
    id: 'air-tools',
    name: 'Air Tools',
    slug: 'air-tools',
    category: 'Productivity & Utilities',
    brand: 'By Tech in Air',
    tagline: 'Everyday File Tools, All in One Place.',
    shortDescription:
      'An all-in-one online utility platform with 178 tools across 9 categories for everyday digital tasks.',
    detailedDescription:
      'Air Tools is an all-in-one online utility platform offering 178 tools across 9 categories, designed to simplify everyday digital tasks for students, professionals, developers, businesses and everyday users.',
    logoPath: '/Images/our-products/air-tools-logo.webp',
    brandColors: ['#7c3aed', '#db2777', '#f97316'],
    status: 'Launched',
    releaseLabel: 'Launched',
    features: [
      { name: 'PDF Tools', availability: 'available' },
      { name: 'Document & Text Tools', availability: 'available' },
      { name: 'Everyday Utilities', availability: 'available' },
      { name: 'Developer Tools', availability: 'available' },
      { name: 'Business & Finance', availability: 'available' },
      { name: 'Banking & Savings', availability: 'available' },
      { name: 'Stock Market Tools', availability: 'available' },
      { name: 'Digital Media Tools', availability: 'available' },
    ],
    toolCount: 178,
    categoryCount: 9,
    officialWebsiteUrl: 'https://air-tools.tech-in-air24.workers.dev/',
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
      'An upcoming intelligent creative platform for transforming ideas, text and images into engaging digital media.',
    detailedDescription:
      'Air Motion AI is an upcoming intelligent creative platform designed to transform ideas, text and images into engaging digital media through artificial intelligence.',
    logoPath: '/Images/our-products/air-motion-ai-logo.webp',
    brandColors: ['#22d3ee', '#2563eb', '#7c3aed'],
    status: 'In Development',
    releaseLabel: 'Coming Soon',
    features: [
      { name: 'Text-to-Video Generation', availability: 'planned' },
      { name: 'Image-to-Video Generation', availability: 'planned' },
      { name: 'AI Image Editing', availability: 'planned' },
      { name: 'AI Video Editing', availability: 'planned' },
      { name: 'Intelligent Audio Generation', availability: 'planned' },
      { name: 'AI-powered Creative Tools', availability: 'planned' },
    ],
    officialWebsiteUrl: null,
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
    status: 'In Development',
    releaseLabel: 'Coming Soon',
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
  inDevelopment: ourProducts.filter((product) => product.status === 'In Development').length,
}

export function getOurProductBySlug(slug) {
  return ourProducts.find((product) => product.slug === slug)
}
