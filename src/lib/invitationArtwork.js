const palettes = [
  ['#572c36', '#d2ad71', '#fff8ec'],
  ['#123b35', '#c4a46a', '#f4f0e2'],
  ['#293756', '#b6c8d8', '#f7f5ef'],
  ['#63432f', '#df9b64', '#fff3df'],
  ['#593d69', '#e3b2b2', '#fff5f1'],
  ['#264d65', '#edbd70', '#f1f8f6'],
  ['#384d39', '#c9b77d', '#fbf7e9'],
  ['#303039', '#d9b866', '#f7f3e8']
]

const previewPeople = {
  wedding: 'Mira Sen & Arjun Das',
  birthday: 'Anaya Rao',
  party: 'The Rao Family',
  family: 'The Nair Family',
  religious: 'The Thomas Family',
  business: 'Nila & Co.',
  education: 'Class of 2027',
  general: 'The Mehta Family'
}

const previewDetails = {
  wedding: '18 April 2027 · 5:30 PM · The Garden House',
  birthday: '22 May 2027 · 4:00 PM · Mango Grove',
  party: 'Saturday, 6:00 PM · The Courtyard',
  family: 'Sunday, 11:00 AM · Lakeview Hall',
  religious: 'Sunday, 9:30 AM · Starlight Chapel',
  business: 'Friday, 10:00 AM · Riverside Arcade',
  education: '12 June 2027 · 3:00 PM · City Auditorium',
  general: 'Saturday, 5:00 PM · The Conservatory'
}

function escapeXml(value) {
  return String(value || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

function seedFor(value) {
  return [...String(value)].reduce(
    (hash, character) => (hash * 33 + character.charCodeAt(0)) >>> 0,
    5381
  )
}

function makeProductOrnament(product, variant, ink, accent) {
  let state = seedFor(`${product.slug || product.id}:${variant}`) || 1
  const random = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 0x100000000
  }

  return Array.from({ length: 7 }, (_, index) => {
    const x = 12 + Math.floor(random() * 240)
    const y = 16 + Math.floor(random() * 320)
    const size = 4 + Math.floor(random() * 7)
    const color = index % 2 === 0 ? accent : ink
    const shape = Math.floor(random() * 4)

    if (shape === 0) {
      return `<circle cx="${x}" cy="${y}" r="${size}" fill="${color}" opacity=".72"/>`
    }
    if (shape === 1) {
      return `<path d="M${x} ${y - size}l${size} ${size} -${size} ${size} -${size} -${size}Z" fill="${color}" opacity=".72"/>`
    }
    if (shape === 2) {
      return `<path d="M${x} ${y - size}l2 ${size - 2} ${size - 2} 2 -${size - 2} 2 -2 ${size} -2 -${size - 2} -${size - 2} -2 ${size - 2} -2 2 -${size - 2} -2Z" fill="${color}" opacity=".72"/>`
    }
    return `<path d="M${x} ${y}c${size} -${size} ${size * 2} -${size} ${size * 2} 0 -${size} ${size} -${size * 2} ${size} -${size * 2} 0Z" fill="${color}" opacity=".72" transform="rotate(${Math.floor(random() * 360)} ${x} ${y})"/>`
  }).join('')
}

function getPalette(product, variant) {
  const seed = seedFor(product.id || product.slug)
  const palette = palettes[(seed + ['classic', 'modern', 'editorial'].indexOf(variant)) % palettes.length]
  if (variant === 'modern') return [palette[0], palettes[(seed + 3) % palettes.length][1], '#f7f9fa']
  if (variant === 'editorial') return [palettes[(seed + 5) % palettes.length][0], palette[1], '#fbf6ed']
  return palette
}

function motifFor(product, ink, accent) {
  const id = `${product.slug || ''} ${product.formType || ''}`.toLowerCase()
  if (/birthday|party|fest|celebration/.test(id)) {
    return `<path d="M136 247c-30-48-78-11-46 28l46 51 46-51c32-39-16-76-46-28Z" fill="${accent}" opacity=".72"/><path d="M120 328l16 31 16-31" fill="none" stroke="${ink}" stroke-width="2"/><circle cx="92" cy="210" r="13" fill="none" stroke="${ink}" stroke-width="3"/><circle cx="181" cy="197" r="10" fill="${accent}"/><path d="M92 223v61m89-51v71" stroke="${ink}" stroke-width="1.5"/>`
  }
  if (/baptism|christen|communion|confirmation|church|prayer/.test(id)) {
    return `<path d="M136 178v108M93 222h86" stroke="${accent}" stroke-width="10" stroke-linecap="round"/><path d="M74 300c24-24 100-24 124 0M87 322c18-16 80-16 98 0" fill="none" stroke="${ink}" stroke-width="2"/><circle cx="136" cy="232" r="84" fill="none" stroke="${accent}" stroke-width="2" opacity=".55"/>`
  }
  if (/nikah|walima/.test(id)) {
    return `<path d="M136 164c-47 38-68 82-68 137h136c0-55-21-99-68-137Z" fill="none" stroke="${accent}" stroke-width="4"/><path d="M170 212a39 39 0 1 1-49 57 34 34 0 0 0 49-57Z" fill="${accent}"/><circle cx="92" cy="195" r="4" fill="${ink}"/><circle cx="180" cy="184" r="4" fill="${ink}"/>`
  }
  if (/puja|religious/.test(id)) {
    return `<path d="M136 188c-30 38-51 64-51 92a51 51 0 0 0 102 0c0-28-21-54-51-92Z" fill="none" stroke="${accent}" stroke-width="4"/><path d="M136 241c-20 23-25 43-12 57 13 14 29 1 12-57Z" fill="${accent}"/><path d="M73 331h126M87 348h98" stroke="${ink}" stroke-width="2"/>`
  }
  if (/business|opening|showroom|corporate|conference|seminar|launch/.test(id)) {
    return `<path d="M72 331V230l64-45 64 45v101" fill="none" stroke="${accent}" stroke-width="4"/><path d="M97 331v-48h27v48m18 0v-72h31v72" fill="none" stroke="${ink}" stroke-width="3"/><path d="M58 331h156" stroke="${ink}" stroke-width="3"/><path d="M136 164v-24m-20 24 20-30 20 30" fill="none" stroke="${accent}" stroke-width="3"/>`
  }
  if (/school|college|graduation|farewell|retirement/.test(id)) {
    return `<path d="m60 225 76-37 76 37-76 38-76-38Z" fill="none" stroke="${accent}" stroke-width="4"/><path d="M91 242v47c24 20 66 20 90 0v-47m31-17v61" fill="none" stroke="${ink}" stroke-width="3"/><path d="M208 286c-11 0-19 9-19 21s8 20 19 20 19-8 19-20-8-21-19-21Z" fill="${accent}"/>`
  }
  if (/house|home|warming|reunion|family/.test(id)) {
    return `<path d="m61 262 75-66 75 66v76H61v-76Z" fill="none" stroke="${accent}" stroke-width="4"/><path d="M120 338v-47h32v47m-62-44h22v22H90m70-22h22v22h-22" fill="none" stroke="${ink}" stroke-width="3"/><path d="M55 262h162" stroke="${ink}" stroke-width="2"/>`
  }
  if (/christmas|new-year|festival/.test(id)) {
    return `<path d="m136 176 9 23 25-2-16 19 8 24-26-12-26 12 8-24-16-19 25 2 9-23Z" fill="${accent}"/><path d="m136 240 52 92H84l52-92Zm-36 58h72m-58-27h44" fill="none" stroke="${ink}" stroke-width="3"/><circle cx="88" cy="202" r="4" fill="${accent}"/><circle cx="184" cy="213" r="5" fill="${accent}"/>`
  }
  if (/wedding|engagement|bridal|haldi|mehndi|sangeet|date/.test(id)) {
    return `<circle cx="136" cy="250" r="71" fill="none" stroke="${accent}" stroke-width="3"/><circle cx="136" cy="250" r="54" fill="none" stroke="${ink}" stroke-width="1.5"/><path d="M136 203c-17-25-47-10-34 12 9 14 34 31 34 31s25-17 34-31c13-22-17-37-34-12Z" fill="${accent}"/><path d="M84 314c18-20 34-23 52-6 18-17 34-14 52 6" fill="none" stroke="${ink}" stroke-width="2"/>`
  }
  return `<circle cx="136" cy="250" r="68" fill="none" stroke="${accent}" stroke-width="3"/><circle cx="136" cy="250" r="45" fill="none" stroke="${ink}" stroke-width="1.5"/><path d="m136 195 12 38 38 17-38 12-12 38-12-38-38-12 38-17 12-38Z" fill="${accent}"/>`
}

function makeLayout(variant, { ink, accent, paper, motif, eventLabel, title, hosts, details }) {
  if (variant === 'modern') {
    return `<rect width="720" height="960" fill="${paper}"/><path d="M455 0h265v960H310c119-174 178-415 145-960Z" fill="${ink}"/><circle cx="568" cy="196" r="116" fill="${accent}" opacity=".18"/><path d="M48 72h210v3H48m0 9h138v2H48" fill="${accent}"/><g transform="translate(445 72) scale(.8)">${motif}</g><text x="54" y="160" fill="${accent}" font-size="17" letter-spacing="5" font-family="Arial,sans-serif">${eventLabel}</text><text x="54" y="270" textLength="455" lengthAdjust="spacingAndGlyphs" fill="${ink}" font-size="38" font-family="Georgia,serif">${title}</text><path d="M54 306h270" stroke="${accent}" stroke-width="3"/><text x="54" y="388" fill="${ink}" font-size="27" font-family="Georgia,serif">You're invited</text><text x="54" y="450" textLength="320" lengthAdjust="spacingAndGlyphs" fill="${ink}" font-size="20" font-family="Arial,sans-serif">${hosts}</text><text x="54" y="515" textLength="335" lengthAdjust="spacingAndGlyphs" fill="${ink}" font-size="16" font-family="Arial,sans-serif">${details}</text><text x="54" y="829" fill="${accent}" font-size="15" letter-spacing="4" font-family="Arial,sans-serif">FICTIONAL SAMPLE PREVIEW</text><path d="M54 790h250" stroke="${ink}" stroke-width="1" opacity=".4"/>`
  }
  if (variant === 'editorial') {
    return `<rect width="720" height="960" fill="${paper}"/><rect x="36" y="36" width="648" height="888" fill="none" stroke="${ink}" stroke-width="2"/><rect x="52" y="52" width="12" height="856" fill="${accent}"/><path d="M90 110h540" stroke="${ink}" stroke-width="1"/><circle cx="540" cy="239" r="101" fill="none" stroke="${accent}" stroke-width="3"/><circle cx="540" cy="239" r="85" fill="none" stroke="${ink}" stroke-width="1"/><g transform="translate(440 140) scale(.72)">${motif}</g><text x="105" y="170" fill="${accent}" font-size="16" letter-spacing="5" font-family="Arial,sans-serif">${eventLabel}</text><text x="105" y="346" textLength="390" lengthAdjust="spacingAndGlyphs" fill="${ink}" font-size="34" font-family="Georgia,serif">${title}</text><text x="105" y="407" fill="${accent}" font-size="25" font-family="Georgia,serif">With joy and gratitude</text><path d="M105 450h460" stroke="${ink}" stroke-width="1"/><text x="105" y="525" fill="${ink}" font-size="20" font-family="Arial,sans-serif">Please join</text><text x="105" y="582" textLength="440" lengthAdjust="spacingAndGlyphs" fill="${ink}" font-size="21" font-family="Georgia,serif">${hosts}</text><text x="105" y="635" textLength="440" lengthAdjust="spacingAndGlyphs" fill="${ink}" font-size="16" font-family="Arial,sans-serif">${details}</text><path d="M105 700h460" stroke="${accent}" stroke-width="1"/><text x="105" y="828" fill="${ink}" font-size="14" letter-spacing="4" font-family="Arial,sans-serif">FICTIONAL SAMPLE PREVIEW</text>`
  }
  return `<rect width="720" height="960" fill="${paper}"/><rect x="34" y="34" width="652" height="892" rx="8" fill="none" stroke="${accent}" stroke-width="3"/><rect x="50" y="50" width="620" height="860" rx="5" fill="none" stroke="${ink}" stroke-width="1"/><path d="M74 124h572M74 838h572" stroke="${accent}" stroke-width="1"/><text x="360" y="170" text-anchor="middle" fill="${accent}" font-size="16" letter-spacing="5" font-family="Arial,sans-serif">${eventLabel}</text><g transform="translate(224 165) scale(.82)">${motif}</g><text x="360" y="424" text-anchor="middle" textLength="520" lengthAdjust="spacingAndGlyphs" fill="${ink}" font-size="31" font-family="Georgia,serif">${title}</text><text x="360" y="514" text-anchor="middle" fill="${ink}" font-size="24" font-family="Georgia,serif">You're warmly invited</text><text x="360" y="561" text-anchor="middle" textLength="460" lengthAdjust="spacingAndGlyphs" fill="${ink}" font-size="18" font-family="Arial,sans-serif">${hosts}</text><path d="M183 589h354" stroke="${accent}" stroke-width="2"/><text x="360" y="647" text-anchor="middle" textLength="500" lengthAdjust="spacingAndGlyphs" fill="${ink}" font-size="16" font-family="Arial,sans-serif">${details}</text><text x="360" y="825" text-anchor="middle" fill="${accent}" font-size="14" letter-spacing="4" font-family="Arial,sans-serif">FICTIONAL SAMPLE PREVIEW</text>`
}

export function createInvitationPreviewDataUrl(product, variant = 'classic', configuration = {}) {
  const [ink, accent, paper] = getPalette(product, variant)
  const title = escapeXml(configuration.eventTitle?.trim() || product.name)
  const eventLabel = escapeXml(product.eventLabel || 'A SPECIAL OCCASION')
  const formType = product.formType || 'general'
  const hosts = escapeXml(configuration.hostName?.trim() || previewPeople[formType] || previewPeople.general)
  const detailText = [
    configuration.eventDate,
    configuration.eventTime,
    configuration.venueName
  ].filter((value) => typeof value === 'string' && value.trim()).join(' · ')
  const details = escapeXml(detailText || previewDetails[formType] || previewDetails.general)
  const motif = `${motifFor(product, ink, accent)}${makeProductOrnament(product, variant, ink, accent)}`
  const artwork = makeLayout(variant, { ink, accent, paper, motif, eventLabel, title, hosts, details })
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="960" viewBox="0 0 720 960" role="img" aria-label="${title} fictional sample preview">${artwork}</svg>`
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`
}

export const INVITATION_SAMPLE_VARIANTS = [
  { id: 'christian-traditional', label: 'Christian Traditional', styleId: 'christian-traditional' },
  { id: 'hindu-traditional', label: 'Hindu Traditional', styleId: 'hindu-traditional' },
  { id: 'royal-luxury', label: 'Royal Luxury', styleId: 'royal-luxury' },
  { id: 'modern-minimalist', label: 'Modern Minimalist', styleId: 'minimalist' },
  { id: 'floral-editorial', label: 'Floral Editorial', styleId: 'floral' },
  { id: 'pastel-soft', label: 'Pastel Soft', styleId: 'pastel' },
  { id: 'black-gold', label: 'Black & Gold', styleId: 'black-and-gold' },
  { id: 'watercolor', label: 'Watercolor', styleId: 'watercolor' },
  { id: 'nature-inspired', label: 'Nature Inspired', styleId: 'nature-inspired' },
  { id: 'cinematic', label: 'Cinematic', styleId: 'cinematic' }
]

export const INVITATION_VIDEO_SAMPLE_VARIANTS = [
  { id: 'video-christian-traditional', label: 'Christian Traditional', videoSrc: '/invitation-videos/animated-christian-traditional.mp4', posterSrc: '/invitation-videos/poster-christian-traditional.webp', styleId: 'christian-traditional' },
  { id: 'video-hindu-traditional', label: 'Hindu Traditional', videoSrc: '/invitation-videos/animated-hindu-traditional.mp4', posterSrc: '/invitation-videos/poster-hindu-traditional.webp', styleId: 'hindu-traditional' },
  { id: 'video-royal-luxury', label: 'Royal Luxury', videoSrc: '/invitation-videos/animated-royal-luxury.mp4', posterSrc: '/invitation-videos/poster-royal-luxury.webp', styleId: 'royal-luxury' },
  { id: 'video-modern-minimalist', label: 'Modern Minimalist', videoSrc: '/invitation-videos/animated-modern-minimalist.mp4', posterSrc: '/invitation-videos/poster-modern-minimalist.webp', styleId: 'minimalist' },
  { id: 'video-floral-editorial', label: 'Floral Editorial', videoSrc: '/invitation-videos/animated-floral-editorial.mp4', posterSrc: '/invitation-videos/poster-floral-editorial.webp', styleId: 'floral' },
  { id: 'video-pastel-soft', label: 'Pastel Soft', videoSrc: '/invitation-videos/animated-pastel-soft.mp4', posterSrc: '/invitation-videos/poster-pastel-soft.webp', styleId: 'pastel' },
  { id: 'video-black-gold', label: 'Black & Gold', videoSrc: '/invitation-videos/animated-black-gold.mp4', posterSrc: '/invitation-videos/poster-black-gold.webp', styleId: 'black-and-gold' },
  { id: 'video-watercolor', label: 'Watercolor', videoSrc: '/invitation-videos/animated-watercolor.mp4', posterSrc: '/invitation-videos/poster-watercolor.webp', styleId: 'watercolor' },
  { id: 'video-nature-inspired', label: 'Nature Inspired', videoSrc: '/invitation-videos/animated-nature-inspired.mp4', posterSrc: '/invitation-videos/poster-nature-inspired.webp', styleId: 'nature-inspired' },
  { id: 'video-cinematic', label: 'Cinematic', videoSrc: '/invitation-videos/animated-cinematic.mp4', posterSrc: '/invitation-videos/poster-cinematic.webp', styleId: 'cinematic' }
]
