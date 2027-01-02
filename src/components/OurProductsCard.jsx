import { Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, ExternalLink, Gamepad2 } from 'lucide-react'
import ProductLogo from './ProductLogo'
import AirBusinessDownloadAction from './AirBusinessDownloadAction'
import TechToolsUserCount from './TechToolsUserCount'

export default function OurProductsCard({ product, index = 0, compact = false }) {
  const reduceMotion = useReducedMotion()
  const actions = product.id === 'air-business' && !product.release?.apkDownloadUrl
    ? [...product.actions].sort((left, right) => (
      left.label === 'Explore App' ? -1 : right.label === 'Explore App' ? 1 : 0
    ))
    : product.actions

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
          <div className="our-product-card-badges">
            <span className={`our-product-status ${product.status === 'Launched' ? 'is-launched' : 'is-development'}`}>
              {product.status}
            </span>
            {product.releaseLabel !== product.status && (
              <span className="our-product-status is-coming-soon">{product.releaseLabel}</span>
            )}
          </div>
        </div>
        <p className="our-product-brand">{product.brand}</p>
        <h3>{product.name}</h3>
        <p className="our-product-tagline">{product.tagline}</p>
        <p className="our-product-description">{product.shortDescription}</p>
      </div>
      <div className="our-product-card-actions">
        {actions.map((action) => {
          const airBusinessUnavailable = product.id === 'air-business' && !product.release?.apkDownloadUrl
          const unavailableDownload = action.type === 'download' && !product.release?.apkDownloadUrl
          const isExploreApp = airBusinessUnavailable && action.type === 'internal' && action.label === 'Explore App'
          const isSecondary = isExploreApp
            ? false
            : unavailableDownload || action.variant === 'secondary'
          const className = isSecondary
            ? 'our-product-secondary-action'
            : 'our-product-primary-action'

          if (action.type === 'download') {
            return <AirBusinessDownloadAction key={action.label} product={product} className={className} />
          }

          if (action.type === 'officialWebsite') {
            if (!product.externalLaunchEnabled || !product.officialWebsiteUrl) return null
            return (
              <div key={action.label} className="our-product-official-action">
                {product.id === 'tech-tools' && <TechToolsUserCount variant="card" />}
                <a
                  href={product.officialWebsiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={className}
                >
                  {action.label} <ExternalLink size={16} aria-hidden="true" />
                </a>
              </div>
            )
          }

          if (action.type === 'internal' && action.href) {
            const ActionIcon = action.icon === 'game' ? Gamepad2 : ArrowRight
            return (
              <Link key={action.label} to={action.href} className={className}>
                {action.label} <ActionIcon size={16} aria-hidden="true" />
              </Link>
            )
          }

          return null
        })}
      </div>
    </motion.article>
  )
}
