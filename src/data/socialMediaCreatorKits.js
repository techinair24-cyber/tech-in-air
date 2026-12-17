const commonFields = [
  { id: 'platform', label: 'Platform', type: 'select', options: ['YouTube', 'Instagram', 'TikTok', 'Facebook', 'LinkedIn'] },
  { id: 'channelName', label: 'Channel or business name', type: 'text' },
  { id: 'contentCategory', label: 'Content category', type: 'select', options: ['Vlog and Lifestyle', 'Technology', 'Education', 'Music', 'Comedy and Funny Videos', 'Drawing and Art', 'Cooking and Food', 'Travel', 'Beauty and Fashion', 'Fitness', 'Business', 'News and Commentary', 'Podcast', 'Entertainment', 'Other'] },
  { id: 'titleText', label: 'Title and required text', type: 'textarea' },
  { id: 'preferredColors', label: 'Preferred colors', type: 'text' },
  { id: 'designStyle', label: 'Design style', type: 'select', options: ['Modern', 'Minimal', 'Bold', 'Editorial', 'Cinematic', 'Playful', 'Professional'] },
  { id: 'additionalInstructions', label: 'Additional instructions', type: 'textarea' }
]

const serviceRows = [
  ['creator-instagram-reel-cover', 'Instagram Reel Cover', 'instagram-reel-cover', '1080 × 1920', ['platform', 'channelName', 'contentCategory', 'titleText', 'preferredColors', 'designStyle', 'customerPhoto', 'brandLogo', 'referenceImage', 'additionalInstructions']],
  ['creator-instagram-post-design', 'Instagram Post Design', 'instagram-post-design', '1080 × 1080 or 1080 × 1350', ['platform', 'channelName', 'contentCategory', 'titleText', 'preferredColors', 'designStyle', 'brandLogo', 'referenceImage', 'additionalInstructions']],
  ['creator-youtube-channel-banner', 'YouTube Channel Banner', 'youtube-channel-banner', '2560 × 1440', ['platform', 'channelName', 'contentCategory', 'titleText', 'preferredColors', 'designStyle', 'brandLogo', 'referenceImage', 'additionalInstructions']],
  ['creator-social-media-profile-logo', 'Social Media Profile Logo', 'social-media-profile-logo', '1080 × 1080', ['platform', 'channelName', 'contentCategory', 'preferredColors', 'designStyle', 'brandLogo', 'referenceImage', 'additionalInstructions']],
  ['creator-promotional-poster', 'Promotional Poster', 'promotional-poster', '1080 × 1350', ['platform', 'channelName', 'contentCategory', 'titleText', 'preferredColors', 'designStyle', 'customerPhoto', 'brandLogo', 'referenceImage', 'contactInformation', 'additionalInstructions']],
  ['creator-business-advertisement-poster', 'Business Advertisement Poster', 'business-advertisement-poster', '1080 × 1350', ['platform', 'channelName', 'titleText', 'preferredColors', 'designStyle', 'brandLogo', 'referenceImage', 'contactInformation', 'additionalInstructions']],
  ['creator-youtube-community-post', 'YouTube Community Post', 'youtube-community-post', '1080 × 1080', ['platform', 'channelName', 'contentCategory', 'titleText', 'preferredColors', 'designStyle', 'brandLogo', 'referenceImage', 'additionalInstructions']],
  ['creator-instagram-story-design', 'Instagram Story Design', 'instagram-story-design', '1080 × 1920', ['platform', 'channelName', 'contentCategory', 'titleText', 'preferredColors', 'designStyle', 'customerPhoto', 'brandLogo', 'referenceImage', 'additionalInstructions']],
  ['creator-festival-social-media-poster', 'Festival Social Media Poster', 'festival-social-media-poster', '1080 × 1350', ['platform', 'channelName', 'titleText', 'preferredColors', 'designStyle', 'brandLogo', 'referenceImage', 'additionalInstructions']],
  ['creator-complete-branding-kit', 'Complete Creator Branding Kit', 'complete-creator-branding-kit', 'Platform-specific deliverables', ['platform', 'channelName', 'contentCategory', 'titleText', 'preferredColors', 'designStyle', 'customerPhoto', 'brandLogo', 'referenceImage', 'contactInformation', 'additionalInstructions']]
]

const plannedUploadFields = {
  customerPhoto: {
    id: 'customerPhoto',
    label: 'Customer photo',
    type: 'planned-upload'
  },
  brandLogo: {
    id: 'brandLogo',
    label: 'Brand logo',
    type: 'planned-upload'
  },
  referenceImage: {
    id: 'referenceImage',
    label: 'Reference image',
    type: 'planned-upload'
  },
  contactInformation: {
    id: 'contactInformation',
    label: 'Contact information to display',
    type: 'text'
  }
}

export const SOCIAL_MEDIA_CREATOR_SERVICES = [
  {
    id: 'creator-youtube-thumbnail',
    name: 'YouTube Thumbnail',
    outputDimension: '1280 × 720',
    sharedProductId: null,
    artworkPath: '/Images/creator-covers/youtube-thumbnail.webp',
    product: {
      id: 'creator-youtube-thumbnail',
      slug: 'creator-youtube-thumbnail',
      name: 'YouTube Thumbnail',
      categoryId: 'creator-kits',
      subcategoryId: 'creator-youtube-thumbnail',
      type: 'custom_service',
      status: 'active',
      availability: 'available',
      priceApproval: 'approved',
      basePrice: 49,
      shortDescription: 'A general-purpose YouTube thumbnail for creators and businesses.',
      description: 'Standard artwork is ₹49. Adding a customer photo is ₹59 total. This service is distinct from the gaming-specific thumbnail.',
      thumbnail: null,
      artworkPath: '/Images/creator-covers/youtube-thumbnail.webp',
      outputDimension: '1280 × 720',
      configurationFields: [
        { id: 'channelName', label: 'Channel name', type: 'text' },
        { id: 'contentCategory', label: 'Content category', type: 'select', options: ['Vlog and Lifestyle', 'Technology', 'Education', 'Music', 'Comedy and Funny Videos', 'Drawing and Art', 'Cooking and Food', 'Travel', 'Beauty and Fashion', 'Fitness', 'Business', 'News and Commentary', 'Podcast', 'Entertainment', 'Other'] },
        { id: 'videoTitle', label: 'Video title', type: 'text' },
        { id: 'thumbnailText', label: 'Thumbnail text', type: 'text' },
        { id: 'preferredColors', label: 'Preferred colors', type: 'text' },
        { id: 'designRequirements', label: 'Design requirements', type: 'textarea' },
        { id: 'referenceImage', label: 'Reference image', type: 'planned-upload' },
        { id: 'additionalInstructions', label: 'Additional instructions', type: 'textarea' }
      ],
      configurationOptions: ['Channel name', 'Content category', 'Video title', 'Thumbnail text', 'Preferred colors', 'Design requirements', 'Optional reference image', 'Additional instructions'],
      gamingType: 'creator-thumbnail',
      outputDimension: '1280 × 720',
      packages: [{
        id: 'creator-youtube-thumbnail-standard',
        name: 'YouTube Thumbnail',
        status: 'active',
        availability: 'available',
        price: 49,
        salePrice: null,
        features: [],
        deliveryDuration: 'To be confirmed',
        revisions: 'To be confirmed',
        fileFormats: ['JPG', 'PNG', 'WebP'],
        requirements: [],
        photoAllowed: true
      }],
      featured: true,
      tags: ['₹49 / ₹59', 'YouTube', '16:9'],
      searchTerms: ['YouTube Thumbnail', 'Creator Thumbnail', 'Social Media', '16:9'],
      requirements: [],
      usageLicense: '',
      createdAt: ''
    }
  },
  ...serviceRows.map(([id, name, filename, outputDimension, fieldIds]) => ({
    id,
    name,
    outputDimension,
    sharedProductId: null,
    artworkPath: `/Images/creator-covers/${filename}.webp`,
    product: {
      id,
      slug: id,
      name,
      categoryId: 'creator-kits',
      subcategoryId: id,
      type: 'custom_service',
      status: 'coming-soon',
      availability: 'coming-soon',
      priceApproval: 'pending',
      basePrice: null,
      shortDescription: `${name} artwork is being prepared; pricing and secure fulfillment are not yet approved.`,
      description: `${name} is planned as a personalized digital design service. Checkout remains disabled until pricing, private uploads, and delivery are verified.`,
      thumbnail: null,
      artworkPath: `/Images/creator-covers/${filename}.webp`,
      outputDimension,
      configurationFields: fieldIds.map((fieldId) =>
        commonFields.find((field) => field.id === fieldId) || plannedUploadFields[fieldId]
      ).concat(id === 'creator-instagram-post-design'
        ? [{
            id: 'outputFormat',
            label: 'Post format',
            type: 'select',
            options: ['Square · 1080 × 1080', 'Portrait · 1080 × 1350']
          }]
        : []),
      configurationOptions: fieldIds.map((fieldId) =>
        (commonFields.find((field) => field.id === fieldId) || plannedUploadFields[fieldId]).label
      ),
      packages: [],
      featured: false,
      tags: ['Coming Soon', 'Social Media Creator Kits', outputDimension],
      searchTerms: [name, 'creator', 'social media', outputDimension],
      requirements: ['Final pricing, original promotional artwork, and secure private upload/delivery must be approved before launch.'],
      usageLicense: 'Commercial usage terms will be published before this service is offered.',
      createdAt: ''
    }
  }))
]

export const COMING_SOON_CREATOR_KIT_PRODUCTS = SOCIAL_MEDIA_CREATOR_SERVICES
  .filter((service) => service.product)
  .map((service) => service.product)

export const CREATOR_KIT_SUBCATEGORIES = SOCIAL_MEDIA_CREATOR_SERVICES.map(
  ({ id, name }) => ({ id, name })
)
