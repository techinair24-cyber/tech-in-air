import { ArrowLeft, BarChart3, BookOpen, Boxes, CreditCard, Receipt, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import AirBusinessDownloadAction from './AirBusinessDownloadAction'
import ProductLogo from './ProductLogo'

const featureIcons = {
  billing: Receipt,
  inventory: Boxes,
  contacts: Users,
  khata: BookOpen,
  reports: BarChart3,
  payments: CreditCard,
}

function formatFileSize(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

function ReleaseDetails({ release }) {
  return (
    <dl className="air-business-release-details">
      <div>
        <dt>Version</dt>
        <dd>{release.versionName}</dd>
      </div>
      <div>
        <dt>App size</dt>
        <dd>{formatFileSize(release.fileSizeBytes)}</dd>
      </div>
      <div>
        <dt>Compatibility</dt>
        <dd>{release.minAndroidVersion}</dd>
      </div>
    </dl>
  )
}

export default function AirBusinessLandingPage({ product }) {
  const { release } = product

  return (
    <div className="air-business-landing">
      <section className="air-business-hero" aria-labelledby="air-business-title">
        <div className="air-business-hero-logo">
          <ProductLogo product={product} />
        </div>
        <div className="air-business-hero-content">
          <div className="air-business-hero-meta">
            <span className="air-business-launched-badge">Launched</span>
            <span>By Tech In Air</span>
          </div>
          <h1 id="air-business-title">Air Business</h1>
          <p className="air-business-tagline">Your Business. Simplified.</p>
          <p className="air-business-intro">
            Manage billing, inventory, customers, expenses and everyday business operations with Air Business.
          </p>
          <ReleaseDetails release={release} />
          <div className="air-business-actions">
            <AirBusinessDownloadAction
              product={product}
              className="air-business-button air-business-button--primary"
            />
            <Link to="/products" className="air-business-button air-business-button--secondary">
              <ArrowLeft size={18} aria-hidden="true" /> Back to Our Products
            </Link>
          </div>
        </div>
      </section>

      <section className="air-business-section" aria-labelledby="air-business-features">
        <header className="air-business-section-heading">
          <p className="air-business-eyebrow">MADE FOR EVERYDAY BUSINESS</p>
          <h2 id="air-business-features">Everything Your Business Needs</h2>
        </header>
        <div className="air-business-feature-grid">
          {product.features.map((feature) => {
            const Icon = featureIcons[feature.icon]
            return (
              <article className="air-business-feature-card" key={feature.name}>
                <span className="air-business-feature-icon" aria-hidden="true">
                  <Icon size={22} strokeWidth={1.8} />
                </span>
                <div>
                  <h3>{feature.name}</h3>
                  <p>{feature.description}</p>
                </div>
              </article>
            )
          })}
        </div>
      </section>

      <section className="air-business-language" aria-labelledby="air-business-language-heading">
        <div>
          <p className="air-business-eyebrow">BUILT FOR YOU</p>
          <h2 id="air-business-language-heading">Your Business, Your Language.</h2>
        </div>
        <ul aria-label="Available languages">
          <li>English</li>
          <li lang="kn">ಕನ್ನಡ</li>
          <li lang="hi">हिन्दी</li>
        </ul>
      </section>

      <section className="air-business-download-section" aria-labelledby="air-business-download-heading">
        <div className="air-business-download-copy">
          <p className="air-business-eyebrow">AIR BUSINESS FOR ANDROID</p>
          <h2 id="air-business-download-heading">Get Air Business for Android</h2>
          <p>Start managing your business from your Android smartphone.</p>
        </div>
        <div className="air-business-download-action">
          <ReleaseDetails release={release} />
          <AirBusinessDownloadAction
            product={product}
            className="air-business-button air-business-button--primary"
          />
        </div>
      </section>

      <section className="air-business-install-section" aria-labelledby="air-business-install-heading">
        <header className="air-business-section-heading">
          <p className="air-business-eyebrow">GETTING STARTED</p>
          <h2 id="air-business-install-heading">How to Install Air Business</h2>
        </header>
        <ol className="air-business-install-steps">
          <li>
            <span aria-hidden="true">01</span>
            <div>
              <h3>Download</h3>
              <p>
                {release.apkDownloadUrl
                  ? 'Tap Download APK to save Air Business to your Android device.'
                  : 'The APK download is temporarily unavailable. Please check back when the official file is ready.'}
              </p>
            </div>
          </li>
          <li>
            <span aria-hidden="true">02</span>
            <div><h3>Open</h3><p>Open your Downloads folder and select Air-Business.apk.</p></div>
          </li>
          <li>
            <span aria-hidden="true">03</span>
            <div><h3>Allow Installation</h3><p>If prompted, allow installation from the browser or file manager used to download the official APK.</p></div>
          </li>
          <li>
            <span aria-hidden="true">04</span>
            <div><h3>Install and Start</h3><p>Tap Install, then open Air Business and set up your business profile.</p></div>
          </li>
        </ol>
      </section>

      <nav className="air-business-support-links" aria-label="Air Business information">
        <Link to={product.privacyUrl}>Privacy Policy</Link>
        <Link to={product.termsUrl}>Terms and Conditions</Link>
        <Link to={product.supportUrl}>Contact Support</Link>
      </nav>
    </div>
  )
}
