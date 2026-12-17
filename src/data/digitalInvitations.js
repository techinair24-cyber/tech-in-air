import {
  INVITATION_SAMPLE_VARIANTS,
  INVITATION_VIDEO_SAMPLE_VARIANTS
} from '../lib/invitationArtwork.js'
import { getStoreProductCover } from './storeProductImages.js'

export const INVITATION_OCCASIONS = [
  { id: 'wedding', name: 'Wedding and engagement' },
  { id: 'party', name: 'Birthday and parties' },
  { id: 'family', name: 'Family occasions' },
  { id: 'religious', name: 'Religious ceremonies' },
  { id: 'business', name: 'Business and corporate' },
  { id: 'education', name: 'School and college' },
  { id: 'celebration', name: 'Festivals and celebrations' },
  { id: 'other', name: 'Other occasions' }
]

export const INVITATION_DIGITAL_NOTICE = 'Digital Product Only. This is a personalized digital invitation. No physical invitation card will be printed or shipped. There is no physical shipping or courier delivery. Completed files are delivered electronically for WhatsApp, email and social media sharing.'

// Placeholder mapping for future manually uploaded, commercially safe invitation templates.
// It intentionally contains no generated or copyrighted template artwork.
export const INVITATION_TEMPLATE_MAPPING = Object.freeze(
  INVITATION_OCCASIONS.map((occasion) => ({
    occasionId: occasion.id,
    occasionName: occasion.name,
    templates: []
  }))
)

export const INVITATION_LANGUAGES = [
  { id: 'english', name: 'English', additionalPaise: 0 },
  { id: 'kannada', name: 'Kannada', additionalPaise: 1900 },
  { id: 'malayalam', name: 'Malayalam', additionalPaise: 1900 },
  { id: 'hindi', name: 'Hindi', additionalPaise: 1900 },
  { id: 'tamil', name: 'Tamil', additionalPaise: 1900 },
  { id: 'telugu', name: 'Telugu', additionalPaise: 1900 },
  { id: 'marathi', name: 'Marathi', additionalPaise: 1900 },
  { id: 'gujarati', name: 'Gujarati', additionalPaise: 1900 },
  { id: 'bengali', name: 'Bengali', additionalPaise: 1900 },
  { id: 'punjabi', name: 'Punjabi', additionalPaise: 1900 },
  { id: 'urdu', name: 'Urdu', additionalPaise: 1900 },
  { id: 'arabic', name: 'Arabic', additionalPaise: 1900 },
  { id: 'konkani', name: 'Konkani', additionalPaise: 1900 },
  { id: 'tulu', name: 'Tulu', additionalPaise: 1900 },
  { id: 'odia', name: 'Odia', additionalPaise: 1900 },
  { id: 'other', name: 'Other custom language', additionalPaise: 1900 }
]

export const INVITATION_STYLES = [
  { id: 'christian-traditional', name: 'Christian traditional' },
  { id: 'hindu-traditional', name: 'Hindu traditional' },
  { id: 'muslim-traditional', name: 'Muslim traditional' },
  { id: 'kerala-traditional', name: 'Kerala traditional' },
  { id: 'karnataka-traditional', name: 'Karnataka traditional' },
  { id: 'south-indian-traditional', name: 'South Indian traditional' },
  { id: 'north-indian-traditional', name: 'North Indian traditional' },
  { id: 'modern-indian', name: 'Modern Indian' },
  { id: 'royal-luxury', name: 'Royal luxury' },
  { id: 'minimalist', name: 'Minimalist' },
  { id: 'floral', name: 'Floral' },
  { id: 'pastel', name: 'Pastel' },
  { id: 'black-and-gold', name: 'Black and gold' },
  { id: 'white-and-gold', name: 'White and gold' },
  { id: 'vintage', name: 'Vintage' },
  { id: 'watercolor', name: 'Watercolor' },
  { id: 'nature-inspired', name: 'Nature-inspired' },
  { id: 'cartoon-playful', name: 'Cartoon and playful' },
  { id: 'professional-corporate', name: 'Professional corporate' },
  { id: 'elegant-typography', name: 'Elegant typography' },
  { id: 'cinematic', name: 'Cinematic' },
  { id: 'custom-theme', name: 'Custom theme' }
]

const weddingStyles = [
  'christian-traditional', 'hindu-traditional', 'muslim-traditional',
  'kerala-traditional', 'karnataka-traditional', 'south-indian-traditional',
  'north-indian-traditional', 'modern-indian', 'royal-luxury', 'minimalist',
  'floral', 'pastel', 'black-and-gold', 'white-and-gold', 'vintage',
  'watercolor', 'nature-inspired', 'cinematic', 'elegant-typography',
  'custom-theme'
]
const familyStyles = [
  'modern-indian', 'royal-luxury', 'minimalist',
  'floral', 'pastel', 'vintage', 'watercolor', 'nature-inspired',
  'elegant-typography', 'custom-theme'
]
const celebrationStyles = [
  'modern-indian', 'minimalist', 'floral', 'pastel', 'watercolor',
  'nature-inspired', 'cartoon-playful', 'elegant-typography', 'cinematic',
  'custom-theme'
]
const businessStyles = [
  'modern-indian', 'minimalist', 'black-and-gold', 'white-and-gold',
  'professional-corporate', 'elegant-typography', 'cinematic', 'custom-theme'
]
const christianStyles = [
  'christian-traditional', 'royal-luxury', 'minimalist', 'floral', 'pastel',
  'white-and-gold', 'watercolor', 'nature-inspired', 'cinematic',
  'elegant-typography', 'custom-theme'
]
const hinduStyles = [
  'hindu-traditional', 'kerala-traditional', 'karnataka-traditional',
  'south-indian-traditional', 'north-indian-traditional', 'modern-indian',
  'royal-luxury', 'minimalist', 'floral', 'pastel', 'watercolor',
  'nature-inspired', 'cinematic', 'elegant-typography', 'custom-theme'
]
const muslimStyles = [
  'muslim-traditional', 'royal-luxury', 'minimalist', 'floral', 'pastel',
  'black-and-gold', 'white-and-gold', 'watercolor', 'nature-inspired',
  'cinematic', 'elegant-typography', 'custom-theme'
]
const neutralCeremonyStyles = [
  'modern-indian', 'minimalist', 'floral', 'pastel', 'white-and-gold',
  'watercolor', 'nature-inspired', 'elegant-typography', 'custom-theme'
]
const educationStyles = [
  'modern-indian', 'minimalist', 'pastel', 'cartoon-playful',
  'professional-corporate', 'elegant-typography', 'cinematic', 'custom-theme'
]

const productRows = [
  ['wedding-invitation', 'Wedding Invitation Card', 99, 'wedding', 'wedding', true, 'static'],
  ['engagement-invitation', 'Engagement Invitation Card', 99, 'wedding', 'wedding', true, 'static'],
  ['birthday-invitation', 'Birthday Invitation Card', 49, 'party', 'birthday', true, 'static'],
  ['housewarming-invitation', 'Housewarming Invitation Card', 79, 'family', 'family', true, 'static'],
  ['baptism-christening-invitation', 'Baptism and Christening Invitation', 79, 'religious', 'religious', true, 'static'],
  ['wedding-anniversary-invitation', 'Wedding Anniversary Invitation', 99, 'family', 'family', true, 'static'],
  ['business-opening-invitation', 'Business Opening Invitation', 99, 'business', 'business', true, 'static'],
  ['animated-video-invitation', 'Animated Video Invitation', 199, 'other', 'general', true, 'animated'],
  ['save-the-date', 'Save the Date Card', 49, 'wedding', 'wedding', true, 'static'],
  ['wedding-reception', 'Wedding Reception Invitation', 99, 'wedding', 'wedding', true, 'static'],
  ['haldi-ceremony', 'Haldi Ceremony Invitation', 79, 'wedding', 'wedding', true, 'static'],
  ['mehndi-ceremony', 'Mehndi Ceremony Invitation', 79, 'wedding', 'wedding', true, 'static'],
  ['sangeet-invitation', 'Sangeet Invitation', 79, 'wedding', 'wedding', true, 'static'],
  ['bridal-shower', 'Bridal Shower Invitation', 79, 'wedding', 'party', true, 'static'],
  ['baby-shower', 'Baby Shower Invitation', 79, 'family', 'family', true, 'static'],
  ['naming-ceremony', 'Naming Ceremony Invitation', 79, 'family', 'religious', true, 'static'],
  ['cradle-ceremony', 'Cradle Ceremony Invitation', 79, 'family', 'family', true, 'static'],
  ['first-holy-communion', 'First Holy Communion Invitation', 79, 'religious', 'religious', true, 'static'],
  ['confirmation-ceremony', 'Confirmation Ceremony Invitation', 79, 'religious', 'religious', true, 'static'],
  ['church-event', 'Church Event Invitation', 79, 'religious', 'religious', true, 'static'],
  ['prayer-meeting', 'Prayer Meeting Invitation', 49, 'religious', 'religious', true, 'static'],
  ['thanksgiving-ceremony', 'Thanksgiving Ceremony Invitation', 79, 'religious', 'religious', true, 'static'],
  ['puja-religious-ceremony', 'Puja and Religious Ceremony Invitation', 79, 'religious', 'religious', true, 'static'],
  ['nikah-invitation', 'Nikah Invitation', 99, 'religious', 'wedding', true, 'static'],
  ['walima-invitation', 'Walima Invitation', 99, 'religious', 'wedding', true, 'static'],
  ['festival-celebration', 'Festival Celebration Invitation', 49, 'celebration', 'party', true, 'static'],
  ['christmas-party', 'Christmas Party Invitation', 49, 'celebration', 'party', true, 'static'],
  ['new-year-party', 'New Year Party Invitation', 49, 'celebration', 'party', true, 'static'],
  ['graduation-invitation', 'Graduation Invitation', 79, 'education', 'education', true, 'static'],
  ['farewell-party', 'Farewell Party Invitation', 79, 'education', 'party', true, 'static'],
  ['retirement-invitation', 'Retirement Invitation', 79, 'family', 'family', true, 'static'],
  ['school-event', 'School Event Invitation', 79, 'education', 'education', true, 'static'],
  ['college-event', 'College Event Invitation', 79, 'education', 'education', true, 'static'],
  ['college-fest', 'College Fest Invitation', 99, 'education', 'party', true, 'static'],
  ['corporate-event', 'Corporate Event Invitation', 99, 'business', 'business', true, 'static'],
  ['conference-seminar', 'Conference and Seminar Invitation', 99, 'business', 'business', true, 'static'],
  ['product-launch', 'Product Launch Invitation', 99, 'business', 'business', true, 'static'],
  ['showroom-opening', 'Shop and Showroom Opening Invitation', 99, 'business', 'business', true, 'static'],
  ['family-reunion', 'Family Reunion Invitation', 79, 'family', 'family', true, 'static'],
  ['get-together', 'Get-together Invitation', 49, 'party', 'party', true, 'static'],
  ['dinner-party', 'Dinner Party Invitation', 49, 'party', 'party', true, 'static'],
  ['surprise-party', 'Surprise Party Invitation', 49, 'party', 'party', true, 'static'],
  ['achievement-celebration', 'Achievement Celebration Invitation', 79, 'celebration', 'party', true, 'static'],
  ['memorial-remembrance', 'Memorial and Remembrance Invitation', 79, 'family', 'family', true, 'static'],
  ['general-event', 'General Event Invitation', 49, 'other', 'general', true, 'static'],
  ['fully-customized-invitation', 'Fully Customized Digital Invitation', 99, 'other', 'general', true, 'static']
]

const styleSetByForm = {
  wedding: weddingStyles,
  family: familyStyles,
  business: businessStyles,
  education: educationStyles,
  party: celebrationStyles,
  birthday: ['modern-indian', 'minimalist', 'floral', 'pastel', 'watercolor', 'nature-inspired', 'cartoon-playful', 'elegant-typography', 'cinematic', 'custom-theme'],
  general: [...new Set([...familyStyles, ...businessStyles])],
  religious: neutralCeremonyStyles
}

const religiousStylesByProduct = {
  'baptism-christening-invitation': christianStyles,
  'first-holy-communion': christianStyles,
  'confirmation-ceremony': christianStyles,
  'church-event': christianStyles,
  'nikah-invitation': muslimStyles,
  'walima-invitation': muslimStyles,
  'puja-religious-ceremony': hinduStyles
}

const eventLabels = {
  wedding: 'WEDDING CELEBRATION',
  party: 'YOU ARE INVITED',
  birthday: 'BIRTHDAY CELEBRATION',
  family: 'FAMILY CELEBRATION',
  religious: 'CEREMONY INVITATION',
  business: 'BUSINESS EVENT',
  education: 'CELEBRATION INVITATION',
  general: 'SPECIAL OCCASION'
}

const supportedLanguages = INVITATION_LANGUAGES.map(({ id }) => id)

export const digitalInvitationProducts = productRows.map(
  ([slugPart, name, price, occasion, formType, confirmedPrice, format]) => {
    const slug = `digital-${slugPart}`
    const styles = religiousStylesByProduct[slugPart] || styleSetByForm[formType]
    const product = {
      id: `invitation-${slugPart}`,
      slug,
      name,
      categoryId: 'invitations',
      subcategoryId: occasion,
      type: 'custom_service',
      status: 'active',
      priceApproval: confirmedPrice ? 'approved' : 'proposed',
      invitationFormat: format,
      occasion,
      formType,
      eventLabel: eventLabels[formType] || eventLabels.general,
      previewDetails: 'Fictional sample · date and venue shown as placeholders',
      galleryArtworkDirectory: `/Images/invitation-gallery-artwork/${slug}`,
      shortDescription: `A personalized ${format === 'animated' ? 'video' : 'digital'} invitation prepared for your ${name.toLowerCase().replace(/ invitation( card)?$/i, '')}.`,
      description: 'A personalized digital invitation service. Preview artwork is illustrative; the finished invitation is created from your approved event details.',
      statusLabel: confirmedPrice ? 'Price confirmed' : 'Proposed price · approval required before production release',
      tags: [format === 'animated' ? 'Animated video' : 'Digital invitation', ...styles.slice(0, 2).map((id) => INVITATION_STYLES.find((style) => style.id === id)?.name || id)],
      searchTerms: [occasion, formType, format, ...styles],
      supportedLanguages,
      styleIds: styles,
      basePrice: price,
      photoPricePaise: 1900,
      languagePricePaise: 1900,
      thumbnail: '',
      images: [],
      sampleDesigns: format === 'animated'
        ? INVITATION_VIDEO_SAMPLE_VARIANTS
        : INVITATION_SAMPLE_VARIANTS,
      packages: [{
        id: 'invitation-base',
        name: 'Personalized digital invitation',
        status: 'active',
        availability: 'available',
        price: String(price),
        salePrice: null,
        features: ['Personalized digital design', 'One minor revision included'],
        deliveryDuration: 'Confirmed after requirements review',
        revisions: 'One minor revision included',
        fileFormats: format === 'animated' ? ['MP4'] : ['JPG', 'PNG', 'PDF'],
        requirements: []
      }],
      featured: slug === 'digital-wedding-invitation',
      requirements: ['Complete the event details before adding this invitation to your cart.'],
      usageLicense: 'Personal event use; no physical card is printed or shipped.',
      createdAt: '2026-12-16T00:00:00.000Z'
    }
    const existingThumbnail = format === 'animated'
      ? '/invitation-covers/digital-animated-video-invitation.webp'
      : `/invitation-covers/${slug}.webp`
    product.thumbnail = getStoreProductCover(product) || existingThumbnail
    const sampleVariants = format === 'animated'
      ? INVITATION_VIDEO_SAMPLE_VARIANTS
      : INVITATION_SAMPLE_VARIANTS
    product.images = sampleVariants.map((sample) => ({
      id: sample.id,
      label: sample.label,
      styleId: sample.styleId,
      src: format === 'animated'
        ? sample.posterSrc
        : `/invitation-designs/${slug}/${sample.id}.webp`,
      ...(sample.videoSrc ? { videoSrc: sample.videoSrc } : {})
    }))
    return product
  }
)

export const invitationProductById = new Map(
  digitalInvitationProducts.map((product) => [product.id, product])
)

export function getInvitationStyles(product) {
  return INVITATION_STYLES.filter((style) => product?.styleIds?.includes(style.id))
}

export function getInvitationProduct(slug) {
  return digitalInvitationProducts.find((product) => product.slug === slug) || null
}

export function getInvitationPriceBreakdown(product, configuration = {}) {
  const basePaise = Number.isSafeInteger(Number(product?.basePrice))
    ? Number(product.basePrice) * 100
    : null
  const languages = Array.isArray(configuration.languages)
    ? [...new Set(configuration.languages.filter((id) => typeof id === 'string'))]
    : []
  const languagePaise = languages.reduce((sum, id) => {
    const language = INVITATION_LANGUAGES.find((item) => item.id === id)
    return sum + (language?.additionalPaise || 0)
  }, 0)
  const photoCount = Array.isArray(configuration.photoUploadIds)
    ? new Set(configuration.photoUploadIds).size
    : 0
  const photoPaise = photoCount * 1900
  return {
    basePaise,
    languagePaise,
    photoPaise,
    photoCount,
    totalPaise: basePaise === null ? null : basePaise + languagePaise + photoPaise
  }
}
