import { Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, Download, ExternalLink } from 'lucide-react'
import ProductLogo from './ProductLogo'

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
        {product.id === 'air-business' && product.release?.apkDownloadUrl ? (
          <a
            href={product.release.apkDownloadUrl}
            download="Air-Business.apk"
            className="our-product-primary-action"
            type="application/vnd.android.package-archive"
          >
            Download App <Download size={16} aria-hidden="true" />
          </a>
        ) : null}
        {(product.externalLaunchEnabled && product.officialWebsiteUrl) ? (
          <a
            href={product.officialWebsiteUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="our-product-primary-action"
          >
            {product.id === 'tech-tools' ? 'Visit Tech Tools' : 'Launch Air Motion AI'} <ExternalLink size={16} aria-hidden="true" />
          </a>
        ) : null}
        <Link
          to={`/products/${product.slug}`}
          className={(product.id === 'tech-tools' || product.id === 'air-motion-ai' || product.id === 'air-business') ? 'our-product-secondary-action' : 'our-product-primary-action'}
        >
          {product.id === 'tech-tools' || product.id === 'air-motion-ai'
            ? 'Learn More'
            : 'Discover the Game'}
          <ArrowRight size={16} aria-hidden="true" />
        </Link>
      </div>
    </motion.article>
  )
}
