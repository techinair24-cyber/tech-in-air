import { useState } from 'react'

export default function ProductLogo({ product, className = '' }) {
  const [failed, setFailed] = useState(false)

  if (!product.logoPath || failed) {
    return (
      <div className={`product-logo-fallback ${className}`} role="img" aria-label={`${product.name} logo unavailable`}>
        <span>{product.name}</span>
      </div>
    )
  }

  return (
    <img
      src={product.logoPath}
      alt={`${product.name} official logo`}
      className={`product-logo ${className}`}
      loading="eager"
      decoding="async"
      onError={() => setFailed(true)}
    />
  )
}
