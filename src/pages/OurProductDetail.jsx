import { Link, useParams } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowLeft, ArrowRight, Download, ExternalLink } from 'lucide-react'
import { getOurProductBySlug, ourProducts } from '../data/ourProducts'
import ProductLogo from '../components/ProductLogo'
import NotFoundPage from './NotFound'

export default function OurProductDetail() {
  const { slug } = useParams()
  const reduceMotion = useReducedMotion()
  const product = getOurProductBySlug(slug)

  if (!product) return <NotFoundPage />

  const otherProducts = ourProducts
    .filter((item) => item.id !== product.id)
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
            {product.id === 'air-business' && product.release && (
              <div className="our-product-release-summary" aria-label="Air Business release information">
                <div><strong>Version {product.release.versionName}</strong><span>Android {product.release.minSdkVersion}+</span></div>
                <div><strong>{(product.release.fileSizeBytes / 1024 / 1024).toFixed(1)} MB</strong><span>APK file size</span></div>
              </div>
            )}

            <div className="our-product-detail-actions">
              {product.id === 'air-business' && product.release?.apkDownloadUrl ? (
                <a
                  href={product.release.apkDownloadUrl}
                  download="Air-Business.apk"
                  className="our-product-primary-action"
                  type="application/vnd.android.package-archive"
                >
                  Download for Android <Download size={17} aria-hidden="true" />
                </a>
              ) : null}
              {(product.externalLaunchEnabled && product.officialWebsiteUrl) ? (
                <a href={product.officialWebsiteUrl} target="_blank" rel="noopener noreferrer" className="our-product-primary-action">
                  {product.id === 'tech-tools' ? 'Visit Tech Tools' : 'Launch Air Motion AI'} <ExternalLink size={17} aria-hidden="true" />
                </a>
              ) : null}
              <Link to="/products" className="our-product-secondary-action">
                <ArrowLeft size={17} aria-hidden="true" /> Back to Our Products
              </Link>
            </div>
          </div>
        </motion.section>

        <section className="our-product-feature-section" aria-labelledby="feature-heading">
          <p className="our-products-eyebrow">{product.status === 'Launched' ? 'AVAILABLE HIGHLIGHTS' : 'PLANNED HIGHLIGHTS'}</p>
          <h2 id="feature-heading">{product.id === 'tech-tools' ? 'Tools for every kind of digital task' : product.id === 'air-motion-ai' ? 'Available creative tools' : 'The planned experience'}</h2>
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

        {product.id === 'air-business' && product.release && (
          <>
            <section className="our-product-language-section" aria-labelledby="language-heading">
              <p className="our-products-eyebrow">LANGUAGE SUPPORT</p>
              <h2 id="language-heading">Use Air Business in your preferred language</h2>
              <div className="our-product-language-list" aria-label="Supported languages">
                <span>English</span>
                <span>ಕನ್ನಡ</span>
                <span>हिन्दी</span>
              </div>
            </section>

            <section className="our-product-download-section" aria-labelledby="download-heading">
              <div>
                <p className="our-products-eyebrow">ANDROID DOWNLOAD</p>
                <h2 id="download-heading">Download the latest Air Business release</h2>
                <p>Version {product.release.versionName} · Android {product.release.minAndroidVersion} or later · {(product.release.fileSizeBytes / 1024 / 1024).toFixed(1)} MB</p>
                <p>Release date: {product.release.releaseDate || 'Pending verification'}</p>
                <details>
                  <summary>SHA-256 checksum</summary>
                  <code>{product.release.sha256}</code>
                </details>
              </div>
              <a
                href={product.release.apkDownloadUrl}
                download="Air-Business.apk"
                className="our-product-primary-action"
                type="application/vnd.android.package-archive"
              >
                Download for Android <Download size={17} aria-hidden="true" />
              </a>
            </section>

            <section className="our-product-install-section" aria-labelledby="install-heading">
              <p className="our-products-eyebrow">INSTALLATION</p>
              <h2 id="install-heading">How to install the APK</h2>
              <ol>
                <li>Download <strong>Air-Business.apk</strong> in Chrome or another Android browser.</li>
                <li>Open the downloaded file from the browser or your file manager.</li>
                <li>If prompted, authorize installation from the browser or file manager.</li>
                <li>Review the app permissions and complete the installation.</li>
              </ol>
              <p>Only allow installation from sources you explicitly recognize. Keep Play Protect and other device security protections enabled.</p>
            </section>

            <section className="our-product-support-section" aria-label="Privacy and support">
              <Link to={product.privacyUrl}>Privacy Policy</Link>
              <Link to={product.termsUrl}>Terms and Conditions</Link>
              <Link to={product.supportUrl}>Contact Support</Link>
            </section>
          </>
        )}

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
