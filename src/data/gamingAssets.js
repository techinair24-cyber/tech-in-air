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
    additionalCategoryIds: ['creator-kits'],
    categoryListings: {
      'creator-kits': {
        name: 'YouTube Thumbnail',
        shortDescription: 'One shared thumbnail service for gaming, live streaming, technology, vlog, education, entertainment, food, travel and business content.',
        subcategoryId: 'creator-youtube-thumbnail'
      }
    },
    tags: ['16:9', 'Gaming', '₹49 / ₹59'],
    searchTerms: ['Gaming Thumbnail', 'YouTube thumbnail', 'gaming graphic', 'creator kits', 'business thumbnail', 'vlog thumbnail'],
    configurationOptions: GAMING_CONFIG_KEYS,
    gamingType: 'thumbnail',
    outputDimension: GAMING_OUTPUT_DIMENSIONS.youtube.id,
    packages: [gamingPackage('gaming-thumbnail-standard', 'Gaming Thumbnail', 49, { photoAllowed: true })]
  },
  {
    id: 'gaming-thumbnail-with-photo',
    slug: 'gaming-thumbnail-with-photo',
    name: 'Gaming Thumbnail with Customer Photo',
    categoryId: 'gaming',
    subcategoryId: 'gaming-family-thumbnail',
    type: 'custom_service',
    status: 'active',
    priceApproval: 'approved',
    basePrice: 49,
    shortDescription: 'A personalized gaming thumbnail that preserves your facial identity.',
    description: 'Includes a secure customer-photo option. Standard artwork is ₹49; include the photo for a ₹10 upgrade at ₹59 total.',
    thumbnail: '/Images/gaming/covers/gaming-thumbnail-with-photo.webp',
    featured: false,
    tags: ['Customer Photo', '16:9', '₹59'],
    searchTerms: ['Gaming Thumbnail', 'Customer Photo', 'Personalized'],
    configurationOptions: GAMING_CONFIG_KEYS,
    gamingType: 'thumbnail-photo',
    outputDimension: GAMING_OUTPUT_DIMENSIONS.youtube.id,
    packages: [gamingPackage('gaming-thumbnail-photo', 'Gaming Thumbnail with Photo', 59, { photoRequired: true })]
  },
  {
    id: 'gaming-youtube-thumbnail',
    slug: 'gaming-youtube-thumbnail',
    name: 'YouTube Gaming Thumbnail',
    categoryId: 'gaming',
    subcategoryId: 'gaming-family-thumbnail',
    type: 'custom_service',
    status: 'active',
    priceApproval: 'approved',
    basePrice: 49,
    shortDescription: 'A polished 1280 × 720 YouTube gaming thumbnail.',
    description: 'Standard thumbnail ₹49. Include a customer photo for ₹59. Optimized for YouTube at 16:9.',
    thumbnail: '/Images/gaming/covers/youtube-gaming-thumbnail.webp',
    featured: false,
    tags: ['YouTube', '1280 × 720', '16:9'],
    searchTerms: ['YouTube Gaming Thumbnail', 'Gaming', 'YouTube'],
    configurationOptions: GAMING_CONFIG_KEYS,
    gamingType: 'youtube-thumbnail',
    outputDimension: GAMING_OUTPUT_DIMENSIONS.youtube.id,
    packages: [gamingPackage('youtube-gaming-thumbnail-standard', 'YouTube Gaming Thumbnail', 49, { photoAllowed: true })]
  },
  {
    id: 'gaming-live-stream-thumbnail',
    slug: 'gaming-live-stream-thumbnail',
    name: 'Live Stream Thumbnail',
    categoryId: 'gaming',
    subcategoryId: 'gaming-family-thumbnail',
    type: 'custom_service',
    status: 'active',
    priceApproval: 'approved',
    basePrice: 49,
    shortDescription: 'A live-stream-focused gaming thumbnail with clear LIVE composition.',
    description: 'Standard live stream thumbnail ₹49. Add a customer photo for ₹59. Digital delivery only.',
    thumbnail: '/Images/gaming/covers/live-stream-thumbnail.webp',
    featured: false,
    tags: ['LIVE', 'Stream', '16:9'],
    searchTerms: ['Live Stream Thumbnail', 'Gaming Live', 'LIVE'],
    configurationOptions: GAMING_CONFIG_KEYS,
    gamingType: 'live-stream-thumbnail',
    outputDimension: GAMING_OUTPUT_DIMENSIONS.youtube.id,
    packages: [gamingPackage('live-stream-thumbnail-standard', 'Live Stream Thumbnail', 49, { photoAllowed: true })]
  },
  {
    id: 'gaming-shorts-reels-thumbnail',
    slug: 'gaming-shorts-reels-thumbnail',
    name: 'Shorts & Reels Gaming Thumbnail',
    categoryId: 'gaming',
    subcategoryId: 'gaming-family-thumbnail',
    type: 'custom_service',
    status: 'active',
    priceApproval: 'approved',
    basePrice: 49,
    shortDescription: 'A vertical 1080 × 1920 gaming cover for Shorts and Reels.',
    description: 'Standard vertical thumbnail ₹49. Add a customer photo for ₹59. Designed for mobile feeds.',
    thumbnail: '/Images/gaming/covers/shorts-reels-thumbnail.webp',
    featured: false,
    tags: ['Shorts', 'Reels', '9:16'],
    searchTerms: ['Shorts Gaming Thumbnail', 'Reels Thumbnail', 'Vertical'],
    configurationOptions: GAMING_CONFIG_KEYS,
    gamingType: 'shorts-reels-thumbnail',
    outputDimension: GAMING_OUTPUT_DIMENSIONS.shorts.id,
    packages: [gamingPackage('shorts-reels-thumbnail-standard', 'Shorts & Reels Gaming Thumbnail', 49, { photoAllowed: true })]
  }
].map((product) => ({
  ...product,
  thumbnail: getStoreProductCover(product)
}))

export const DRAFT_GAMING_PRODUCTS = [
  ['gaming-channel-logo', 'Gaming Channel Logo', 'gaming/covers/gaming-channel-logo.webp'],
  ['gaming-youtube-banner', 'YouTube Gaming Banner', 'gaming/covers/youtube-gaming-banner.webp'],
  ['gaming-profile-picture', 'Gaming Profile Picture', 'gaming/covers/gaming-profile-picture.webp'],
  ['gaming-stream-overlay', 'Stream Overlay', 'gaming/covers/stream-overlay.webp'],
  ['gaming-starting-soon-screen', 'Starting Soon Screen', 'gaming/covers/starting-soon-screen.webp'],
  ['gaming-be-right-back-screen', 'Be Right Back Screen', 'gaming/covers/be-right-back-screen.webp'],
  ['gaming-stream-ending-screen', 'Stream Ending Screen', 'gaming/covers/stream-ending-screen.webp'],
  ['gaming-giveaway-poster', 'Gaming Giveaway Poster', 'gaming/covers/gaming-giveaway-poster.webp'],
  ['gaming-tournament-poster', 'Gaming Tournament Poster', 'gaming/covers/gaming-tournament-poster.webp'],
  ['gaming-team-logo', 'Gaming Team Logo', 'gaming/covers/gaming-team-logo.webp'],
  ['gaming-social-media-poster', 'Gaming Social Media Poster', 'gaming/covers/gaming-social-media-poster.webp'],
  ['gaming-complete-branding-pack', 'Complete Gaming Branding Pack', 'gaming/covers/gaming-branding-pack.webp']
].map(([id, name, thumbnail]) => ({
  id,
  slug: id,
  name,
  categoryId: 'gaming',
  subcategoryId: 'gaming-family-branding',
  type: 'custom_service',
  status: 'coming-soon',
  availability: 'coming-soon',
  priceApproval: 'proposed',
  basePrice: null,
  shortDescription: 'Coming Soon — pricing is awaiting approval.',
  description: 'Proposed Gaming Asset product. It is not available for purchase until approved pricing and delivery scope are confirmed.',
  thumbnail: getStoreProductCover({
    id,
    thumbnail: `/Images/${thumbnail}`
  }),
  featured: false,
  tags: ['Coming Soon'],
  searchTerms: [name, 'Gaming'],
  configurationOptions: GAMING_CONFIG_KEYS,
  packages: []
}))
