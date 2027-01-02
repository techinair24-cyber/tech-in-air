import {
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  BookOpen,
  Box,
  Briefcase,
  Camera,
  Check,
  Clock3,
  Code2,
  Crown,
  CreditCard,
  Eye,
  FileText,
  Film,
  GraduationCap,
  Heart,
  Image,
  Landmark,
  Search,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  User,
  Wrench,
} from 'lucide-react'
import { Link } from 'react-router-dom'
import ProductLogo from './ProductLogo'
import TechToolsUserCount from './TechToolsUserCount'

const featureIcons = {
  file: FileText,
  image: Image,
  document: BookOpen,
  media: Film,
  code: Code2,
  education: GraduationCap,
  business: Briefcase,
  banking: Landmark,
  markets: TrendingUp,
  search: Search,
  health: Heart,
  utility: Wrench,
  shield: ShieldCheck,
  view: Eye,
  time: Clock3,
  camera: Camera,
  environment: Box,
  player: User,
}

function ProductHero({ product }) {
  const launchAction = product.actions.find((action) => (
    action.type === 'officialWebsite'
    && product.externalLaunchEnabled
    && product.officialWebsiteUrl
  ))

  return (
    <section className={`product-experience-hero product-experience-hero--${product.id}`}>
      <div className={`product-experience-logo product-experience-logo--${product.id}`}>
        <ProductLogo product={product} />
      </div>
      <div className="product-experience-copy">
        <div className="product-experience-meta">
          <span className="product-experience-category">{product.category}</span>
          {product.platform && <span className="product-experience-platform">{product.platform}</span>}
          <span className={`product-experience-status ${product.status === 'Launched' ? 'is-launched' : 'is-development'}`}>
            {product.status}
          </span>
          {product.releaseLabel !== product.status && (
            <span className="product-experience-release">{product.releaseLabel}</span>
          )}
        </div>
        <p className="product-experience-brand">
          {product.id === 'night-shift-3am' ? 'Developer' : product.brand}
          {product.id === 'night-shift-3am' && <span> · {product.brand}</span>}
        </p>
        <h1>{product.name}</h1>
        <p className="product-experience-tagline">{product.tagline}</p>
        <p className="product-experience-description">{product.detailedDescription}</p>

        {product.id === 'tech-tools' && (
          <div className="product-experience-stats" aria-label="Tech Tools overview">
            <div><strong>{product.toolCount}</strong><span>Online tools</span></div>
            <div><strong>{product.categoryCount}</strong><span>Categories</span></div>
            <TechToolsUserCount variant="detail" />
          </div>
        )}

        <div className="product-experience-actions">
          {launchAction && (
            <a
              href={product.officialWebsiteUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="our-product-primary-action"
            >
              {launchAction.label} <ArrowUpRight size={17} aria-hidden="true" />
            </a>
          )}
          {product.id === 'night-shift-3am' && (
            <span className="product-experience-coming-soon">
              <Sparkles size={17} aria-hidden="true" /> Coming Soon
            </span>
          )}
          <Link to="/products" className="our-product-secondary-action">
            <ArrowLeft size={17} aria-hidden="true" /> Back to Our Products
          </Link>
        </div>
      </div>
    </section>
  )
}

function FeatureSection({ product }) {
  return (
    <section className={`product-experience-features product-experience-features--${product.id}`} aria-labelledby="product-features-heading">
      <header className="product-experience-section-heading">
        <p className="our-products-eyebrow">
          {product.status === 'Launched' ? 'PRODUCT HIGHLIGHTS' : 'IN DEVELOPMENT'}
        </p>
        <h2 id="product-features-heading">{product.featureHeading}</h2>
      </header>
      <div className="product-experience-feature-grid">
        {product.features.map((feature) => {
          const Icon = featureIcons[feature.icon]
          return (
            <article
              className={`product-experience-feature${feature.availability === 'planned' ? ' is-planned' : ''}`}
              key={feature.name}
            >
              <span className="product-experience-feature-icon" aria-hidden="true">
                <Icon size={21} strokeWidth={1.8} />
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
  )
}

function PricingSection({ product }) {
  if (!product.pricing) return null

  return (
    <section className="product-experience-pricing" aria-labelledby="product-pricing-heading">
      <header className="product-experience-section-heading">
        <p className="our-products-eyebrow">SIMPLE MONTHLY PLANS</p>
        <h2 id="product-pricing-heading">Choose Your Plan</h2>
      </header>
      <div className="product-experience-pricing-grid">
        {product.pricing.map((plan) => (
          <article className={`product-experience-price-card${plan.featured ? ' is-featured' : ''}`} key={plan.name}>
            {plan.featured && <span className="product-experience-popular">Most Popular</span>}
            {plan.name === 'Pro' && (
              <span className="product-experience-pro-crown" aria-label="Pro plan">
                <Crown size={22} fill="currentColor" aria-hidden="true" />
              </span>
            )}
            <h3>{plan.name}</h3>
            <p className="product-experience-price">
              <strong>{plan.price}</strong><span>{plan.period}</span>
            </p>
            <ul>
              <li><Check size={17} aria-hidden="true" />{plan.tools}</li>
              <li><Check size={17} aria-hidden="true" />Browser-based workspace</li>
              <li><Check size={17} aria-hidden="true" />Local-first file processing</li>
            </ul>
          </article>
        ))}
      </div>
      <a
        className="product-experience-pricing-link"
        href={product.officialWebsiteUrl}
        target="_blank"
        rel="noopener noreferrer"
      >
        View plans on Tech Tools <ArrowUpRight size={16} aria-hidden="true" />
      </a>
    </section>
  )
}

function ComingSoonSection() {
  return (
    <section className="night-shift-coming-soon" aria-labelledby="night-shift-coming-soon-heading">
      <p>THE NIGHT IS STILL UNFOLDING</p>
      <h2 id="night-shift-coming-soon-heading">Coming Soon</h2>
      <span>Night Shift 3AM is in development for Android.</span>
    </section>
  )
}

export default function ProductDetailExperience({ product }) {
  return (
    <div className={`product-experience product-experience--${product.id}`}>
      <ProductHero product={product} />
      <FeatureSection product={product} />
      <PricingSection product={product} />
      {product.id === 'night-shift-3am' && <ComingSoonSection />}
    </div>
  )
}
