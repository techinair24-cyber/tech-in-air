export const AIR_BUSINESS_APK_DOWNLOAD_URL = 'https://github.com/techinair24-cyber/air-business-releases/releases/latest/download/Air-Business.apk'

export const ourProducts = [
  {
    id: 'tech-tools',
    name: 'Tech Tools',
    slug: 'tech-tools',
    category: 'Productivity & Utilities',
    brand: 'A product by Tech In Air',
    tagline: '320 Online Tools. One Powerful Workspace.',
    shortDescription:
      'Work with PDFs, images, documents, data and everyday utilities in one fast, private, browser-based workspace.',
    detailedDescription:
      'Work with PDFs, images, documents, data and everyday utilities — fast, private and right in your browser. Files are processed locally in browser memory without permanent uploads.',
    logoPath: '/Images/our-products/tech-tools-logo.png',
    brandColors: ['#7c3aed', '#db2777', '#f97316'],
    status: 'Launched',
    releaseLabel: 'Launched',
    platform: 'Web',
    featureHeading: 'Tools for Every Task',
    features: [
      { name: 'PDF Tools', description: 'Merge, split, compress, rotate, watermark, extract text and convert PDF files in your browser.', icon: 'file', availability: 'available' },
      { name: 'Image Tools', description: 'Compress, resize, crop, convert and inspect images without uploading them.', icon: 'image', availability: 'available' },
      { name: 'Document Tools', description: 'Analyze, clean and convert documents and structured text such as CSV and JSON.', icon: 'document', availability: 'available' },
      { name: 'Media Tools', description: 'Prepare social media images, audio, subtitles, watermarks, palettes and design assets.', icon: 'media', availability: 'available' },
      { name: 'Developer Tools', description: 'Format, validate, encode, decode, hash and compare common development data.', icon: 'code', availability: 'available' },
      { name: 'Education Tools', description: 'Use GPA, attendance, engineering, timetable and study-planning calculators.', icon: 'education', availability: 'available' },
      { name: 'Business Tools', description: 'Prepare GST-ready invoices, quotations, purchase orders, receipts and business calculations.', icon: 'business', availability: 'available' },
      { name: 'Banking Tools', description: 'Estimate savings, deposits, investments, loan eligibility and repayment scenarios.', icon: 'banking', availability: 'available' },
      { name: 'Stock & Market Tools', description: 'Calculate average price, profit and loss, brokerage, dividends and portfolio measures.', icon: 'markets', availability: 'available' },
      { name: 'SEO Tools', description: 'Create metadata, sitemaps, Open Graph tags, structured data and campaign links.', icon: 'search', availability: 'available' },
      { name: 'Health Tools', description: 'Organize privacy-first health records and use practical health calculators and planners.', icon: 'health', availability: 'available' },
      { name: 'Utility Tools', description: 'Use everyday calculators, unit and currency converters, QR codes and password tools.', icon: 'utility', availability: 'available' },
    ],
    toolCount: 320,
    categoryCount: 12,
    pricing: [
      { name: 'Free', price: '₹0', period: 'forever', tools: '209 accessible tools', featured: false },
      { name: 'Plus', price: '₹99', period: '/month', tools: '302 accessible tools', featured: true },
      { name: 'Pro', price: '₹199', period: '/month', tools: '320 accessible tools', featured: false },
    ],
    officialWebsiteUrl: 'https://tech-tools.tech-in-air24.workers.dev/',
    externalLaunchEnabled: true,
    actions: [
      { type: 'officialWebsite', label: 'Visit Tech Tools', variant: 'primary' },
      { type: 'internal', label: 'Learn More', href: '/products/tech-tools', variant: 'secondary' },
    ],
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
    platform: 'Web',
    featureHeading: 'AI-Powered Creative Tools',
    features: [
      { name: 'Text-to-Image', description: 'Create images from text prompts with the available image-generation tool.', icon: 'image', availability: 'available' },
      { name: 'Video Merge', description: 'Combine video clips into a single video from the browser.', icon: 'media', availability: 'available' },
      { name: 'Watermark Utility', description: 'Add or edit watermarks on images and videos you are authorized to use.', icon: 'shield', availability: 'available' },
    ],
    officialWebsiteUrl: 'https://air-motion-ai.tech-in-air24.workers.dev/',
    externalLaunchEnabled: true,
    actions: [
      { type: 'officialWebsite', label: 'Launch Air Motion AI', variant: 'primary' },
      { type: 'internal', label: 'Learn More', href: '/products/air-motion-ai', variant: 'secondary' },
    ],
    screenshots: [],
    promotionalVideoUrl: null,
    trailerUrl: null,
    displayOrder: 2,
  },
  {
    id: 'air-business',
    name: 'Air Business',
    slug: 'air-business',
    category: 'Business Management & Billing',
    brand: 'By Tech In Air',
    tagline: 'Your Business. Simplified.',
    shortDescription:
      'Air Business is an Android business management application for billing, inventory and everyday operations.',
    detailedDescription:
      'Manage billing, inventory, customers, expenses and everyday business operations with Air Business.',
    logoPath: '/Images/our-products/air-business-logo.png',
    brandColors: ['#102b50', '#17365e', '#d8b56b'],
    status: 'Launched',
    releaseLabel: 'Launched',
    platform: 'Android',
    features: [
      {
        name: 'Billing & GST Invoices',
        description: 'Create GST invoices and download or share them with customers.',
        icon: 'billing',
        availability: 'available',
      },
      {
        name: 'Inventory Management',
        description: 'Manage products and keep everyday inventory records organized.',
        icon: 'inventory',
        availability: 'available',
      },
      {
        name: 'Customers & Suppliers',
        description: 'Maintain customer and supplier details alongside your business.',
        icon: 'contacts',
        availability: 'available',
      },
      {
        name: 'Digital Khata',
        description: 'Keep digital ledger records for day-to-day business transactions.',
        icon: 'khata',
        availability: 'available',
      },
      {
        name: 'Expenses & Reports',
        description: 'Record expenses and review profit and business reports.',
        icon: 'reports',
        availability: 'available',
      },
      {
        name: 'Payments & Business Management',
        description: 'Track payments and reminders, use QR payments, manage staff and customize your business profile.',
        icon: 'payments',
        availability: 'available',
      },
    ],
    officialWebsiteUrl: null,
    externalLaunchEnabled: false,
    actions: [
      { type: 'download', label: 'Download APK', variant: 'primary' },
      { type: 'internal', label: 'Explore App', href: '/products/air-business', variant: 'secondary' },
    ],
    screenshots: [],
    promotionalVideoUrl: null,
    trailerUrl: null,
    release: {
      applicationName: 'Air Business',
      platform: 'Android',
      versionName: '1.0.0',
      apkDownloadUrl: AIR_BUSINESS_APK_DOWNLOAD_URL,
      fileSizeBytes: 75245178,
      minAndroidVersion: 'Android 8.0 and above',
      sha256: '64704D93A14C86C92074BA37CC8A1372E2343594FB0B9B0D4B5D0D8028AFCFCD',
    },
    privacyUrl: '/privacy-policy',
    termsUrl: '/terms-and-conditions',
    supportUrl: '/contact',
    displayOrder: 3,
  },
  {
    id: 'night-shift-3am',
    name: 'Night Shift 3AM',
    slug: 'night-shift-3am',
    category: 'First-Person Psychological Horror',
    brand: 'Tech In Air',
    tagline: 'Not Every Night Ends at Sunrise.',
    shortDescription:
      'A psychological horror game in development for Android, set at the mysterious Blackwood Research Centre.',
    detailedDescription:
      'Step into the night shift at Blackwood Research Centre. What begins as an ordinary security assignment gradually becomes a disturbing investigation into unexplained events, hidden experiments and the secrets of Project Echo.',
    logoPath: '/Images/our-products/night-shift-3am-logo.webp',
    brandColors: ['#09090b', '#991b1b', '#27272a'],
    status: 'Under Development',
    releaseLabel: 'Coming Soon',
    platform: 'Android',
    featureHeading: 'Gameplay Features',
    features: [
      { name: 'First-Person Horror', description: "Experience the research centre through Daniel's perspective.", icon: 'view', availability: 'planned' },
      { name: 'Eight-Night Campaign', description: 'Progress through eight increasingly disturbing nights.', icon: 'time', availability: 'planned' },
      { name: 'CCTV Surveillance', description: 'Monitor security feeds and investigate unusual activity.', icon: 'camera', availability: 'planned' },
      { name: 'Story-Driven Exploration', description: 'Discover evidence and gradually uncover the mystery behind the research centre.', icon: 'search', availability: 'planned' },
      { name: 'Immersive 3D Environments', description: 'Explore atmospheric locations and detailed surroundings.', icon: 'environment', availability: 'planned' },
      { name: 'Single-Player Experience', description: 'Experience a focused psychological horror campaign designed for Android.', icon: 'player', availability: 'planned' },
    ],
    officialWebsiteUrl: null,
    screenshots: [],
    promotionalVideoUrl: null,
    trailerUrl: null,
    actions: [
      { type: 'internal', label: 'Discover the Game', href: '/products/night-shift-3am', variant: 'primary', icon: 'game' },
    ],
    displayOrder: 4,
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

export function getRelatedOurProducts(productId) {
  return ourProducts.filter((product) => product.id !== productId)
}
