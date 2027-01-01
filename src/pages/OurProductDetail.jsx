import { Link, useParams } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowLeft, ArrowRight, ExternalLink } from 'lucide-react'
import { getOurProductBySlug, ourProducts } from '../data/ourProducts'
import ProductLogo from '../components/ProductLogo'
import AirBusinessLandingPage from '../components/AirBusinessLandingPage'
import NotFoundPage from './NotFound'

export default function OurProductDetail() {
  const { slug } = useParams()
  const reduceMotion = useReducedMotion()
  const product = getOurProductBySlug(slug)

  if (!product) return <NotFoundPage />

  const otherProducts = ourProducts
    .filter((item) => (
      item.id !== product.id
      && !(product.id === 'air-business' && item.id === 'night-shift-3am')
    ))
    .sort((a, b) => a.displayOrder - b.displayOrder)

  return (
    <div className={`our-product-detail our-product-detail--${product.id}`}>
      <div className="container">
        <nav className="our-product-breadcrumb" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span aria-hidden="true">/</span>
          <Link to="/products">Our Products</Link>
          <span aria-hidden="true">/</span>
          <span aria-current="page">{product.name}</span>
        </nav>

        {product.id === 'air-business' ? (
          <AirBusinessLandingPage product={product} />
        ) : (
          <>
            <motion.section
              className="our-product-detail-hero"
              initial={reduceMotion ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.5 }}
            >
              <div className="our-product-detail-logo">
                <ProductLogo product={product} />
              </div>
              <div className="our-product-detail-copy">
                <div className="our-product-detail-meta">
                  <span>{product.category}</span>
                  <span className={`our-product-status ${product.status === 'Launched' ? 'is-launched' : 'is-development'}`}>
                    {product.releaseLabel}
                  </span>
                </div>
                <p className="our-product-brand">{product.brand}</p>
                <h1>{product.name}</h1>
                <p className="our-product-detail-tagline">{product.tagline}</p>
                <p className="our-product-detail-description">{product.detailedDescription}</p>

                {product.status === 'Under Development' && (
                  <div className="our-product-coming-soon">
                    <strong>Under development</strong>
                    <span>Currently under active development.</span>
                  </div>
                )}

                {product.id === 'tech-tools' && (
                  <div className="our-product-stats" aria-label="Tech Tools overview">
                    <div><strong>{product.toolCount}</strong><span>Online tools</span></div>
                    <div><strong>{product.categoryCount}</strong><span>Categories</span></div>
                  </div>
                )}

                <div className="our-product-detail-actions">
                  {product.actions.filter((action) => (
                    action.type === 'officialWebsite'
                    && product.externalLaunchEnabled
                    && product.officialWebsiteUrl
                  )).map((action) => (
                    <a key={action.label} href={product.officialWebsiteUrl} target="_blank" rel="noopener noreferrer" className="our-product-primary-action">
                      {action.label} <ExternalLink size={17} aria-hidden="true" />
                    </a>
                  ))}
                  <Link to="/products" className="our-product-secondary-action">
                    <ArrowLeft size={17} aria-hidden="true" /> Back to Our Products
                  </Link>
                </div>
              </div>
            </motion.section>

            <section className="our-product-feature-section" aria-labelledby="feature-heading">
              <p className="our-products-eyebrow">{product.status === 'Launched' ? 'AVAILABLE HIGHLIGHTS' : 'PLANNED HIGHLIGHTS'}</p>
              <h2 id="feature-heading">{product.id === 'tech-tools' ? 'Tools for every kind of digital task' : 'Available creative tools'}</h2>
              <div className="our-product-feature-grid">
                {product.features.map((feature) => (
                  <article className="our-product-feature" key={feature.name}>
                    <span aria-hidden="true" />
                    <div>
                      <h3>{feature.name}</h3>
                      {feature.availability === 'planned' && <p>Planned feature — in development</p>}
                    </div>
                  </article>
                ))}
              </div>
            </section>

            {product.pricing && (
              <section className="our-product-pricing-section" aria-labelledby="pricing-heading">
                <p className="our-products-eyebrow">PLANS & ACCESS</p>
                <h2 id="pricing-heading">Choose the right level of access</h2>
                <div className="our-product-pricing-grid">
                  {product.pricing.map((plan) => (
                    <article className={`our-product-price-card${plan.featured ? ' is-featured' : ''}`} key={plan.name}>
                      {plan.featured && <span className="our-product-price-badge">Most Popular</span>}
                      <h3>{plan.name}</h3>
                      <p className="our-product-price"><strong>{plan.price}</strong><span>{plan.period}</span></p>
                      <p className="our-product-price-access">{plan.tools}</p>
                      <ul>
                        <li>{plan.name === 'Free' ? 'Essential everyday tools' : plan.name === 'Plus' ? 'Expanded professional toolkit' : 'Complete access to all 320 tools'}</li>
                        <li>Responsive browser-based experience</li>
                        <li>No software installation required</li>
                      </ul>
                    </article>
                  ))}
                </div>
              </section>
            )}

            {product.screenshots.length > 0 && (
              <section className="our-product-media-section" aria-label={`${product.name} media`}>
                {product.screenshots.map((src) => (
                  <img key={src} src={src} alt="" loading="lazy" decoding="async" />
                ))}
                {product.promotionalVideoUrl && <video src={product.promotionalVideoUrl} controls />}
                {product.trailerUrl && <video src={product.trailerUrl} controls />}
              </section>
            )}
          </>
        )}

        <section className="our-product-discovery" aria-labelledby="discover-heading">
          <h2 id="discover-heading">Discover other Tech in Air products</h2>
          <div className="our-product-discovery-grid">
            {otherProducts.map((item) => (
              <Link key={item.id} to={`/products/${item.slug}`} className="our-product-discovery-card">
                <ProductLogo product={item} />
                <div>
                  <p>{item.category}</p>
                  <h3>{item.name}</h3>
                  <span>{item.releaseLabel} <ArrowRight size={15} aria-hidden="true" /></span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  )
}
