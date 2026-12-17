import { getStoreProductCover } from './storeProductImages.js'

export const GAMING_STYLES = [
  { id: 'battle-royale', name: 'Battle Royale' },
  { id: 'open-world', name: 'Open World' },
  { id: 'racing', name: 'Racing' },
  { id: 'horror', name: 'Horror' },
  { id: 'survival', name: 'Survival' },
  { id: 'action', name: 'Action' },
  { id: 'esports', name: 'Esports' },
  { id: 'live-stream', name: 'Live Stream' },
  { id: 'giveaway', name: 'Giveaway' },
  { id: 'cinematic', name: 'Cinematic' },
  { id: 'funny-gaming', name: 'Funny Gaming' },
  { id: 'minimal-gaming', name: 'Minimal Gaming' },
  { id: 'neon-gaming', name: 'Neon Gaming' },
  { id: 'professional-creator', name: 'Professional Creator' }
]

export const GAMING_GALLERY_ARTWORK_DIRECTORY = '/Images/gaming-gallery-artwork'
export const GAMING_GALLERY_ARTWORK_REQUIREMENTS = [
  'battle-royale',
  'open-world',
  'racing',
  'horror',
  'survival',
  'action',
  'esports',
  'live-stream',
  'giveaway',
  'cinematic',
  'neon-gaming',
  'professional-creator'
].map((styleId) => ({
  styleId,
  filename: `${styleId}.webp`,
  path: `${GAMING_GALLERY_ARTWORK_DIRECTORY}/${styleId}.webp`
}))

export const GAMING_OUTPUT_DIMENSIONS = {
  youtube: { id: 'youtube-16-9', label: 'YouTube thumbnail — 16:9 (1280 × 720)' },
  shorts: { id: 'shorts-9-16', label: 'Shorts & Reels — 9:16 (1080 × 1920)' },
  profile: { id: 'profile-1-1', label: 'Profile picture — 1:1 (1080 × 1080)' },
  banner: { id: 'banner-2560-1440', label: 'YouTube channel banner — 2560 × 1440 (safe area)' },
  stream: { id: 'stream-16-9', label: 'Stream screen or overlay — 16:9 (1920 × 1080)' }
}

export const GAMING_CONFIG_KEYS = [
  'channelName',
  'gameName',
  'platform',
  'contentCategory',
  'videoTitle',
  'thumbnailText',
  'videoType',
  'designStyle',
  'preferredColors',
  'selectedDesign',
  'characterOrScene',
  'customerPhotoIncluded',
  'customerPhotoUploadId',
  'referenceUploadId',
  'outputDimension',
  'additionalInstructions',
  'customerRequirements'
]

export const SHARED_THUMBNAIL_CONTENT_CATEGORIES = [
  'Gaming',
  'Live Stream',
  'Technology',
  'Vlog',
  'Education',
  'Entertainment',
  'Food',
  'Travel',
  'Business'
]

export const GAMING_SAMPLES = GAMING_STYLES.map((style, styleIndex) =>
  Array.from({ length: 10 }, (_, designIndex) => ({
    id: `${style.id}-${String(designIndex + 1).padStart(2, '0')}`,
    label: `${style.name} ${designIndex + 1}`,
    styleId: style.id,
    styleName: style.name,
    image: `/Images/gaming/samples/${style.id}-${String(designIndex + 1).padStart(2, '0')}.webp`
  }))
).flat()

function gamingPackage(id, name, price, details = {}) {
  return {
    id,
    name,
    status: 'active',
    availability: 'available',
    price,
    salePrice: null,
    features: [],
    deliveryDuration: 'To be confirmed',
    revisions: 'To be confirmed',
    fileFormats: ['JPG', 'PNG', 'WebP'],
    requirements: [],
    ...details
  }
}

export const ACTIVE_GAMING_PRODUCTS = [
  {
    id: 'gaming-thumbnail',
    slug: 'gaming-thumbnail',
    name: 'Gaming Thumbnail',
    categoryId: 'gaming',
    subcategoryId: 'gaming-family-thumbnail',
    type: 'custom_service',
    status: 'active',
    priceApproval: 'approved',
    basePrice: 49,
    shortDescription: 'A bold, original gaming thumbnail with or without your photo.',
    description: 'Personalized digital gaming thumbnail. Standard artwork is ₹49. Adding your customer photo is ₹59. No physical product or shipping is involved.',
    thumbnail: '/Images/gaming/covers/gaming-thumbnail.webp',
    featured: true,
    tags: ['16:9', 'Gaming', '₹49 / ₹59'],
    searchTerms: ['Gaming Thumbnail', 'YouTube thumbnail', 'gaming graphic', 'creator kits', 'business thumbnail', 'vlog thumbnail'],
    configurationOptions: GAMING_CONFIG_KEYS,
    gamingType: 'thumbnail',
    outputDimension: GAMING_OUTPUT_DIMENSIONS.youtube.id,
    packages: [gamingPackage('gaming-thumbnail-standard', 'Gaming Thumbnail', 49, { photoAllowed: true })]
  },
  {
    id: 'gaming-shorts-reels-thumbnail',
    slug: 'gaming-shorts-reels-thumbnail',
    name: 'Gaming Shorts & Reels Cover',
    categoryId: 'gaming',
    subcategoryId: 'gaming-family-thumbnail',
    type: 'custom_service',
    status: 'coming-soon',
    availability: 'coming-soon',
    priceApproval: 'proposed',
    basePrice: null,
    shortDescription: 'A vertical 1080 × 1920 gaming cover for Shorts and Reels.',
    description: 'Standard vertical thumbnail ₹49. Add a customer photo for ₹59. Designed for mobile feeds.',
    thumbnail: '/Images/gaming/covers/shorts-reels-thumbnail.webp',
    featured: false,
    tags: ['Shorts', 'Reels', '9:16'],
    searchTerms: ['Shorts Gaming Thumbnail', 'Reels Thumbnail', 'Vertical'],
    configurationOptions: GAMING_CONFIG_KEYS,
    gamingType: 'shorts-reels-thumbnail',
    outputDimension: GAMING_OUTPUT_DIMENSIONS.shorts.id,
    packages: []
  },
  {
    id: 'gaming-logos',
    slug: 'gaming-logos',
    name: 'Gaming Logos',
    categoryId: 'gaming',
    subcategoryId: 'gaming-family-branding',
    type: 'custom_service',
    status: 'coming-soon',
    availability: 'coming-soon',
    priceApproval: 'proposed',
    basePrice: null,
    shortDescription: 'Choose a gaming channel logo, team logo or gaming profile picture.',
    description: 'A consolidated gaming logo service with an in-product logo type selection. Final pricing and checkout require approval.',
    thumbnail: '/Images/gaming-covers/Neon Gaming Channel Logo Service-6.webp',
    featured: false,
    tags: ['Coming Soon', 'Channel', 'Team', 'Profile'],
    searchTerms: ['Gaming Channel Logo', 'Gaming Team Logo', 'Gaming Profile Picture'],
    configurationOptions: GAMING_CONFIG_KEYS,
    gamingType: 'logos',
    outputDimension: GAMING_OUTPUT_DIMENSIONS.profile.id,
    packages: []
  },
  {
    id: 'gaming-channel-banner',
    slug: 'gaming-channel-banner',
    name: 'Gaming Channel Banner',
    categoryId: 'gaming',
    subcategoryId: 'gaming-family-branding',
    type: 'custom_service',
    status: 'coming-soon',
    availability: 'coming-soon',
    priceApproval: 'proposed',
    basePrice: null,
    shortDescription: 'A branded gaming banner tailored to your selected platform.',
    description: 'Platform selection and channel branding requirements are captured before final artwork preparation. Pricing requires approval.',
    thumbnail: '/Images/gaming-covers/Neon Gaming Banner Showcase-1.webp',
    featured: false,
    tags: ['Coming Soon', 'Channel Banner'],
    searchTerms: ['Gaming YouTube Banner', 'Channel Banner', 'Gaming'],
    configurationOptions: GAMING_CONFIG_KEYS,
    gamingType: 'channel-banner',
    outputDimension: GAMING_OUTPUT_DIMENSIONS.banner.id,
    packages: []
  },
  {
    id: 'gaming-live-stream-graphics',
    slug: 'gaming-live-stream-graphics',
    name: 'Live Stream Graphics',
    categoryId: 'gaming',
    subcategoryId: 'gaming-family-branding',
    type: 'custom_service',
    status: 'coming-soon',
    availability: 'coming-soon',
    priceApproval: 'proposed',
    basePrice: null,
    shortDescription: 'Stream overlays and ready-state screens for individual or bundled selection.',
    description: 'Choose a stream overlay, Starting Soon, Be Right Back, or Stream Ending screen. Individual prices and totals will appear after approval.',
    thumbnail: '/Images/gaming-covers/Neon Tech In Air Stream Overlay-3.webp',
    featured: false,
    tags: ['Coming Soon', 'Stream Overlay', 'Screens'],
    searchTerms: ['Stream Overlay', 'Starting Soon', 'Be Right Back', 'Stream Ending'],
    configurationOptions: GAMING_CONFIG_KEYS,
    gamingType: 'live-stream-graphics',
    outputDimension: GAMING_OUTPUT_DIMENSIONS.stream.id,
    packages: []
  },
  {
    id: 'gaming-posters',
    slug: 'gaming-posters',
    name: 'Gaming Posters',
    categoryId: 'gaming',
    subcategoryId: 'gaming-family-branding',
    type: 'custom_service',
    status: 'coming-soon',
    availability: 'coming-soon',
    priceApproval: 'proposed',
    basePrice: null,
    shortDescription: 'Giveaway, tournament, social media and event announcement posters.',
    description: 'Select the poster type and provide poster-specific content requirements. Final pricing requires approval.',
    thumbnail: '/Images/gaming-covers/Tech in Air Gaming Tournament Poster-4.webp',
    featured: false,
    tags: ['Coming Soon', 'Giveaway', 'Tournament', 'Event'],
    searchTerms: ['Gaming Giveaway Poster', 'Gaming Tournament Poster', 'Gaming Social Media Poster'],
    configurationOptions: GAMING_CONFIG_KEYS,
    gamingType: 'gaming-posters',
    outputDimension: GAMING_OUTPUT_DIMENSIONS.youtube.id,
    packages: []
  },
  {
    id: 'gaming-complete-branding-pack',
    slug: 'gaming-complete-branding-pack',
    name: 'Complete Gaming Branding Pack',
    categoryId: 'gaming',
    subcategoryId: 'gaming-family-branding',
    type: 'custom_service',
    status: 'coming-soon',
    availability: 'coming-soon',
    priceApproval: 'proposed',
    basePrice: null,
    shortDescription: 'A combined gaming branding service with package contents awaiting approval.',
    description: 'Package contents and pricing are not yet defined or approved. No purchase will be enabled until scope and secure checkout are confirmed.',
    thumbnail: '/Images/gaming-covers/Neon Gaming Branding Pack-6.webp',
    featured: false,
    tags: ['Coming Soon', 'Branding Pack'],
    searchTerms: ['Complete Gaming Branding Pack', 'Gaming Branding'],
    configurationOptions: GAMING_CONFIG_KEYS,
    gamingType: 'complete-branding-pack',
    outputDimension: GAMING_OUTPUT_DIMENSIONS.youtube.id,
    packages: []
  }
].map((product) => ({
  ...product,
  thumbnail: getStoreProductCover(product)
}))

export const DRAFT_GAMING_PRODUCTS = []
