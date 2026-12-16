
import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import StoreProductGrid from '../components/store/StoreProductGrid'
import {
  ArrowUpRight,
  ArrowRight,
  Headphones,
  ShieldCheck,
  Download,
} from 'lucide-react'
import {
  STORE_CATEGORIES,
  getCategoryAvailability,
  getCategoryStartingPackage,
  RESUME_MARKETS
} from '../data/storeProducts'
import {
  formatStorePaise,
  getPriceBreakdown
} from '../lib/storePricing'
import { ChristmasStoreAccent } from '../components/ChristmasEdition'

function CategoryCard({ category, onSelect }) {
  const [imageFailed, setImageFailed] = useState(false)
  const startingPackage = getCategoryStartingPackage(category.id)
  const startingPrice = startingPackage
    ? getPriceBreakdown(startingPackage).subtotalPaise
    : null
  const availability = getCategoryAvailability(category.id)
  const marketName = RESUME_MARKETS.find(
    (market) => market.id === startingPackage?.countryCode
  )?.name

  return (
    <button
      type="button"
      onClick={() => onSelect(category.id)}
      aria-label={`Explore ${category.name}: ${category.description}`}
      className="store-category-card group"
    >
      <div className="store-category-media" aria-hidden="true">
        {!imageFailed && (
          <img
            src={category.image}
            alt=""
            loading="lazy"
            decoding="async"
            onError={() => setImageFailed(true)}
            className="store-category-image"
          />
        )}
        <div className="store-category-overlay" />
      </div>

      <div className="store-category-content">
        <h3 className="store-category-title">
          {category.name}
        </h3>

        <p className="store-category-description">
          {category.description}
        </p>

        <p className="store-category-price">
          {startingPrice === null
            ? availability === 'contact'
              ? 'Contact for pricing'
              : 'Coming soon'
            : `${marketName ? `${marketName} · ` : ''}From ${formatStorePaise(startingPrice)}`}
        </p>
        <p className="mt-4 text-xs font-semibold uppercase tracking-wide text-white/85">
          {availability === 'coming-soon' ? 'Coming Soon' : 'Explore Collection'}
        </p>
      </div>

      <span className="store-category-link" aria-hidden="true">
        <ArrowUpRight size={19} className="store-category-arrow" />
      </span>
    </button>
  )
}

export default function Store() {
  const [searchParams] = useSearchParams()
  const initialCategory = searchParams.get('category')
  const [selectedCategory, setSelectedCategory] = useState(
    initialCategory && initialCategory !== 'all' ? initialCategory : 'all'
  )

  function selectCategory(id) {
    setSelectedCategory(id)

    window.requestAnimationFrame(() => {
      document.getElementById('store-catalogue')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start'
      })
    })
  }

  return (
    <div className="pb-20">

      {/* Premium store hero */}
      <section className="mx-auto max-w-7xl px-4 pt-4 sm:px-6 lg:px-8">
        <div className="relative isolate overflow-hidden rounded-[28px] border border-white/10 bg-gradient-to-br from-[#071426] via-[#0d1d34] to-[#081321] text-white shadow-[0_28px_80px_rgba(3,10,23,0.2)]">

          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_78%_6%,rgba(41,151,255,0.16),transparent_38%)]" />
          <ChristmasStoreAccent />

          <div className="relative grid items-center gap-10 px-6 py-10 sm:px-10 sm:py-14 lg:grid-cols-[1.05fr_0.95fr] lg:gap-12 lg:px-14 lg:py-16">

            <div className="min-w-0">
              <p className="mb-5 text-xs font-semibold uppercase tracking-[0.2em] text-blue-200 sm:mb-6">
                TECH IN AIR STORE
              </p>

              <h1 className="max-w-2xl text-4xl font-semibold leading-[1.08] tracking-[-0.04em] sm:text-5xl lg:text-[3.6rem]">
                Digital essentials.
                <span className="mt-2 block text-blue-200">
                  Endless possibilities.
                </span>
              </h1>

              <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-300 sm:mt-7 sm:text-lg">
                Discover digital products, professional services
                and creative resources for your career, business
                and next big idea.
              </p>

              <div className="mt-8 flex flex-wrap gap-3">
                <a
                href="#store-catalogue"
                  onClick={(event) => {
                    event.preventDefault()
                  document.getElementById('store-catalogue')?.scrollIntoView({
                      behavior: 'smooth',
                      block: 'start'
                    })
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3.5 text-sm font-semibold !text-white transition hover:bg-blue-700"
                >
                  Explore Store
                  <ArrowRight size={18} />
                </a>

                <Link
                  to="/contact"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-6 py-3.5 text-sm font-medium !text-white transition hover:border-white/35 hover:bg-white/10"
                >
                  Custom Requirements
                  <ArrowUpRight size={17} />
                </Link>
                <Link
                  to="/store/orders"
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 px-6 py-3.5 text-sm font-medium !text-white transition hover:border-white/35 hover:bg-white/10"
                >
                  Track Order
                  <ArrowRight size={17} />
                </Link>
              </div>
            </div>

            <div className="mx-auto w-full max-w-[560px] min-w-0">
              <div className="grid grid-cols-3 gap-3 sm:gap-4">
                <div className="group col-span-3 overflow-hidden rounded-2xl border border-white/10 bg-[#101c2c] shadow-xl sm:rounded-3xl">
                  <img
                    src="/Images/store/digital-design.webp"
                    alt="Digital design creative workspace"
                    loading="eager"
                    fetchPriority="high"
                    decoding="async"
                    className="aspect-[16/9] w-full object-cover transition-transform duration-700 group-hover:scale-[1.035]"
                  />
                </div>

                {[
                  {
                    src: '/Images/store/source-code.webp',
                    alt: 'Source code development workspace'
                  },
                  {
                    src: '/Images/store/creator-kits.webp',
                    alt: 'Social media creator studio'
                  },
                  {
                    src: '/Images/store/gaming.webp',
                    alt: 'Gaming assets and neon-lit gaming setup'
                  }
                ].map((image) => (
                  <div
                    key={image.src}
                    className="group min-w-0 overflow-hidden rounded-xl border border-white/10 bg-[#101c2c] shadow-lg sm:rounded-2xl"
                  >
                    <img
                      src={image.src}
                      alt={image.alt}
                      loading="lazy"
                      decoding="async"
                      className="aspect-[16/9] w-full object-cover transition-transform duration-700 group-hover:scale-[1.04]"
                    />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Product catalogue */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <StoreProductGrid
          category={selectedCategory}
          onCategoryChange={setSelectedCategory}
        />
      </div>

      {/* Category catalogue */}
      <section
        id="store-categories"
        className="mx-auto max-w-7xl scroll-mt-32 px-4 pt-14 sm:px-6 lg:px-8"
      >
        <div className="mb-8">
          <span className="text-xs font-semibold uppercase tracking-[0.2em] text-blue-500">
            Explore our collection
          </span>

          <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">
            Shop by category.
          </h2>

          <p className="mt-3 max-w-xl text-sm leading-relaxed opacity-60 sm:text-base">
            Find the right digital resources and professional
            services for your requirements.
          </p>
        </div>

        <div className="store-category-grid grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
          {STORE_CATEGORIES.map((category) => (
            <CategoryCard
              key={category.id}
              category={category}
              onSelect={selectCategory}
            />
          ))}
        </div>
      </section>

      {/* Store benefits */}
      <section className="mx-auto max-w-7xl px-4 pt-16 sm:px-6 lg:px-8">
        <div className="grid gap-8 border-y border-[var(--foreground)]/10 py-10 sm:grid-cols-3">

          {[
            {
              Icon: ShieldCheck,
              title: 'Original Resources',
              description: 'Products created or licensed for distribution.'
            },
            {
              Icon: Download,
              title: 'Digital Convenience',
              description: 'Digital products without physical shipping.'
            },
            {
              Icon: Headphones,
              title: 'Personalized Support',
              description: 'Contact us for your specific requirements.'
            }
          ].map(({ Icon, title, description }) => (
            <div key={title} className="flex items-start gap-4">
              <div className="rounded-xl bg-blue-500/10 p-3 text-blue-500">
                <Icon size={25} strokeWidth={1.6} />
              </div>

              <div>
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-1 text-sm leading-relaxed opacity-60">
                  {description}
                </p>
              </div>
            </div>
          ))}

        </div>
      </section>

      {/* Custom order CTA */}
      <section className="mx-auto max-w-7xl px-4 pt-14 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-blue-500/20 bg-blue-500/5 p-8 sm:flex-row sm:items-center">

          <div>
            <h2 className="text-2xl font-bold">
              Looking for something custom?
            </h2>

            <p className="mt-2 text-sm leading-relaxed opacity-70">
              Tell us what you need. We can discuss a personalized
              digital solution for you.
            </p>
          </div>

          <Link
            to="/contact"
            className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-700"
          >
            Discuss Requirements
            <ArrowUpRight size={17} />
          </Link>

        </div>
      </section>

    </div>
  )
}
