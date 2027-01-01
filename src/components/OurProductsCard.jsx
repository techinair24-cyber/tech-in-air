import { Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, ExternalLink } from 'lucide-react'
import ProductLogo from './ProductLogo'
import AirBusinessDownloadAction from './AirBusinessDownloadAction'

export default function OurProductsCard({ product, index = 0, compact = false }) {
  const reduceMotion = useReducedMotion()

  return (
    <motion.article
      className={`our-product-card our-product-card--${product.id}${compact ? ' our-product-card--compact' : ''}`}
      initial={reduceMotion ? false : { opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: reduceMotion ? 0 : 0.45, delay: reduceMotion ? 0 : index * 0.08 }}
      whileHover={reduceMotion ? undefined : { y: -5 }}
    >
      <div className="our-product-card-glow" aria-hidden="true" />
      <div className="our-product-card-logo">
        <ProductLogo product={product} />
      </div>
      <div className="our-product-card-copy">
        <div className="our-product-card-meta">
          <span>{product.category}</span>
          <span className={`our-product-status ${product.status === 'Launched' ? 'is-launched' : 'is-development'}`}>
            {product.releaseLabel}
          </span>
        </div>
        <p className="our-product-brand">{product.brand}</p>
        <h3>{product.name}</h3>
        <p className="our-product-tagline">{product.tagline}</p>
        <p className="our-product-description">{product.shortDescription}</p>
      </div>
      <div className="our-product-card-actions">
        {product.actions.map((action) => {
          const className = action.variant === 'secondary'
            ? 'our-product-secondary-action'
            : 'our-product-primary-action'

          if (action.type === 'download') {
            return <AirBusinessDownloadAction key={action.label} product={product} className={className} />
          }

          if (action.type === 'officialWebsite') {
            if (!product.externalLaunchEnabled || !product.officialWebsiteUrl) return null
            return (
              <a
                key={action.label}
                href={product.officialWebsiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={className}
              >
                {action.label} <ExternalLink size={16} aria-hidden="true" />
              </a>
            )
          }

          return (
            <Link key={action.label} to={action.href} className={className}>
              {action.label} <ArrowRight size={16} aria-hidden="true" />
            </Link>
          )
        })}
      </div>
    </motion.article>
  )
}
