const escapeXml = (value) => String(value || '')
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')

export function createGamingSampleDataUrl(sample, productName = 'Gaming Thumbnail') {
  const palettes = [
    ['#07111f', '#14d9ff', '#ffb703'],
    ['#17072b', '#a855f7', '#22d3ee'],
    ['#21070c', '#ef4444', '#facc15'],
    ['#09130d', '#22c55e', '#eab308'],
    ['#111827', '#f97316', '#fb7185'],
    ['#0f172a', '#38bdf8', '#c084fc']
  ]
  const seed = [...sample.id].reduce((hash, char) => ((hash * 31) + char.charCodeAt(0)) >>> 0, 17)
  const [base, accent, second] = palettes[seed % palettes.length]
  const title = escapeXml(sample.label)
  const label = escapeXml(sample.styleName)
  const product = escapeXml(productName)
  const variant = seed % 4
  const leftPanel = variant === 0
    ? `<circle cx="220" cy="360" r="170" fill="${accent}" opacity=".16"/><path d="M90 610L220 170l130 440Z" fill="none" stroke="${accent}" stroke-width="18"/>`
    : variant === 1
      ? `<polygon points="70,610 210,165 350,610" fill="${accent}" opacity=".12"/><rect x="105" y="210" width="230" height="320" rx="115" fill="none" stroke="${second}" stroke-width="16"/>`
      : variant === 2
        ? `<circle cx="220" cy="340" r="195" fill="${accent}" opacity=".10"/><path d="M70 520h300M100 470l120-210 120 210" fill="none" stroke="${second}" stroke-width="16"/>`
        : `<rect x="65" y="170" width="310" height="430" rx="36" fill="${accent}" opacity=".10"/><path d="M105 520l115-300 115 300" fill="none" stroke="${accent}" stroke-width="16"/>`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1280" height="720" viewBox="0 0 1280 720">
    <defs><linearGradient id="bg" x1="0" x2="1"><stop stop-color="${base}"/><stop offset="1" stop-color="#020617"/></linearGradient></defs>
    <rect width="1280" height="720" fill="url(#bg)"/>
    <g transform="translate(${variant * 20} 0)">${leftPanel}</g>
    <path d="M430 0h850v720H360c160-210 190-485 70-720Z" fill="${accent}" opacity=".10"/>
    <rect x="70" y="64" width="1140" height="592" rx="30" fill="none" stroke="${second}" stroke-width="3" opacity=".45"/>
    <text x="470" y="220" fill="${second}" font-size="38" font-family="Arial,sans-serif" letter-spacing="7">${label.toUpperCase()}</text>
    <text x="470" y="330" fill="#ffffff" font-size="78" font-weight="800" font-family="Arial,sans-serif">${title}</text>
    <text x="470" y="390" fill="#cbd5e1" font-size="28" font-family="Arial,sans-serif">${product}</text>
    <rect x="470" y="465" width="430" height="74" rx="37" fill="${accent}"/>
    <text x="685" y="512" text-anchor="middle" fill="#07111f" font-size="28" font-weight="800" font-family="Arial,sans-serif">ORIGINAL SAMPLE</text>
  </svg>`
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`
}
