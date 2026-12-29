import React from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { founderIdentity } from '../data/founder'
import { ourProducts } from '../data/ourProducts'

const aboutProducts = [
  {
    ...ourProducts.find((product) => product.slug === 'tech-tools'),
    aboutDescription: '320 online tools across 12 categories for everyday productivity.',
  },
  {
    ...ourProducts.find((product) => product.slug === 'air-motion-ai'),
    aboutDescription: 'Transform imagination into motion with AI-powered creative tools.',
  },
  {
    ...ourProducts.find((product) => product.slug === 'night-shift-3am'),
    aboutDescription: 'An atmospheric horror survival experience set at Blackwood Research Centre.',
  },
]

export default function AboutPage() {
  const reduceMotion = useReducedMotion()
  const duration = reduceMotion ? 0 : 0.62

  const reveal = {
    initial: reduceMotion ? false : { opacity: 0, y: 18 },
    whileInView: { opacity: 1, y: 0 },
    viewport: { once: true, amount: 0.16 },
    transition: { duration, ease: [0.22, 1, 0.36, 1] },
  }

  return (
    <div className="about-premium">
      <header className="about-premium-hero">
        <div className="container about-premium-hero-grid">
          <motion.div
            className="about-premium-hero-copy"
            initial={reduceMotion ? false : 'hidden'}
            animate="visible"
            variants={{
              hidden: {},
              visible: { transition: { staggerChildren: reduceMotion ? 0 : 0.09 } },
            }}
          >
            <motion.p
              className="about-premium-eyebrow"
              variants={{
                hidden: { opacity: 0, y: 12 },
                visible: { opacity: 1, y: 0, transition: { duration } },
              }}
            >
              About Tech in Air
            </motion.p>
            <motion.h1
              variants={{
                hidden: { opacity: 0, y: 18 },
                visible: { opacity: 1, y: 0, transition: { duration } },
              }}
            >
              Building Technology for Everyday Possibilities.
            </motion.h1>
            <motion.p
              className="about-premium-intro"
              variants={{
                hidden: { opacity: 0, y: 14 },
                visible: { opacity: 1, y: 0, transition: { duration } },
              }}
            >
              Tech in Air is an independent technology initiative focused on developing useful digital products,
              intelligent applications and innovative experiences.
            </motion.p>
          </motion.div>

          <motion.div
            className="about-premium-brand-panel"
            initial={reduceMotion ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration, delay: reduceMotion ? 0 : 0.16, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className="about-premium-brand-orbit" aria-hidden="true">
              <span />
              <span />
            </div>
            <img
              src="/Logo/Tech in Air Logo.png"
              alt="Tech in Air"
              width="520"
              height="520"
              decoding="async"
            />
          </motion.div>
        </div>
      </header>

      <main>
        <section id="about-story" className="about-premium-story">
          <div className="container about-premium-story-grid">
            <motion.div className="about-premium-story-heading" {...reveal}>
              <p className="about-premium-eyebrow">Our story</p>
              <h2>An idea begins with a practical question.</h2>
            </motion.div>

            <motion.div className="about-premium-story-copy" {...reveal}>
              <p>
                Tech in Air began on August 6, 2026, with a clear purpose: to explore how technology can solve
                everyday problems and create experiences that feel useful, understandable and purposeful.
              </p>
              <div className="about-premium-timeline" aria-label="Tech in Air timeline">
                <div className="about-premium-timeline-track" aria-hidden="true">
                  <motion.span
                    initial={reduceMotion ? false : { scaleY: 0 }}
                    whileInView={{ scaleY: 1 }}
                    viewport={{ once: true, amount: 0.5 }}
                    transition={{ duration: reduceMotion ? 0 : 0.8, ease: [0.22, 1, 0.36, 1] }}
                  />
                </div>
                <div className="about-premium-timeline-item">
                  <span className="about-premium-timeline-dot" aria-hidden="true" />
                  <div>
                    <time dateTime="2026-08-06">August 6, 2026</time>
                    <p>The starting point for an independent initiative to build practical digital technology.</p>
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        <section id="about-founder" className="about-premium-founder">
          <div className="container about-premium-founder-grid">
            <motion.div className="about-premium-founder-portrait" {...reveal}>
              <img
                src={founderIdentity.photoUrl}
                alt={`${founderIdentity.name}, ${founderIdentity.designation}`}
                width="420"
                height="520"
                loading="lazy"
                decoding="async"
              />
            </motion.div>

            <motion.div className="about-premium-founder-copy" {...reveal}>
              <p className="about-premium-eyebrow">Founder</p>
              <h2>{founderIdentity.name}</h2>
              <p className="about-premium-founder-role">
                {founderIdentity.designation}
              </p>
              <p>
                Founder of Tech in Air, guiding the initiative's creative direction and technical development
                as it builds practical digital products and intelligent applications.
              </p>
            </motion.div>
          </div>
        </section>

        <section id="about-purpose" className="about-premium-purpose">
          <div className="container">
            <motion.div className="about-premium-section-heading" {...reveal}>
              <p className="about-premium-eyebrow">Direction</p>
              <h2>Where we are going</h2>
            </motion.div>

            <div className="about-premium-purpose-grid">
              <motion.article className="about-premium-purpose-vision" {...reveal}>
                <div className="about-premium-purpose-line-art" aria-hidden="true">
                  <svg className="about-globe-illustration" viewBox="0 0 360 180">
                    <defs>
                      <radialGradient id="about-globe-surface" cx="34%" cy="28%" r="72%">
                        <stop offset="0%" stopColor="#eef6ff" />
                        <stop offset="58%" stopColor="#cbdcf0" />
                        <stop offset="100%" stopColor="#92abc5" />
                      </radialGradient>
                      <linearGradient id="about-globe-orbit" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#5e91c2" />
                        <stop offset="100%" stopColor="#2f587e" />
                      </linearGradient>
                    </defs>
                    <ellipse className="about-globe-shadow" cx="180" cy="154" rx="82" ry="10" />
                    <g className="about-globe-body">
                      <circle cx="180" cy="90" r="62" fill="url(#about-globe-surface)" />
                      <ellipse cx="180" cy="90" rx="31" ry="62" fill="none" />
                      <ellipse cx="180" cy="90" rx="58" ry="24" fill="none" />
                      <path d="M122 78C146 92 214 92 238 78M126 107C154 119 208 119 234 107M180 28V152" />
                      <path className="about-globe-continent" d="M150 48l18-9 17 8 7 15-14 10-20-5-13-10zm49 37l17-7 15 12-6 15-18 6-10-11zm-55 34l17-7 12 12-8 17-17-5z" />
                    </g>
                    <g className="about-globe-network">
                      <ellipse className="about-globe-orbit about-globe-orbit-a" cx="180" cy="90" rx="104" ry="38" />
                      <ellipse className="about-globe-orbit about-globe-orbit-b" cx="180" cy="90" rx="82" ry="106" />
                      <path d="M126 68l54 22 58-26M180 90l-35 49M180 90l45 44" />
                      <circle cx="126" cy="68" r="5" />
                      <circle cx="180" cy="90" r="6" />
                      <circle cx="238" cy="64" r="5" />
                      <circle cx="145" cy="139" r="4" />
                      <circle cx="225" cy="134" r="5" />
                    </g>
                    <g className="about-globe-satellite">
                      <circle cx="284" cy="90" r="9" fill="#fff" stroke="url(#about-globe-orbit)" />
                      <path d="M284 81v18M275 90h18" />
                    </g>
                  </svg>
                </div>
                <div className="about-premium-purpose-content">
                  <span>01</span>
                  <h3>Our Vision</h3>
                  <p>
                    To make innovative, practical and accessible technology part of everyday life.
                  </p>
                </div>
              </motion.article>

              <motion.article className="about-premium-purpose-mission" {...reveal}>
                <div className="about-premium-purpose-line-art" aria-hidden="true">
                  <svg className="about-ecosystem-illustration" viewBox="0 0 360 180">
                    <g className="about-ecosystem-flow">
                      <path d="M82 88H126M234 88H278M180 52V72M180 108V128" />
                      <circle cx="104" cy="88" r="3" />
                      <circle cx="256" cy="88" r="3" />
                      <circle cx="180" cy="62" r="3" />
                      <circle cx="180" cy="118" r="3" />
                    </g>
                    <g className="about-app-module about-app-module-main">
                      <rect x="126" y="48" width="108" height="84" rx="10" />
                      <rect x="138" y="61" width="84" height="10" rx="5" />
                      <circle cx="146" cy="66" r="2" />
                      <rect x="138" y="82" width="36" height="36" rx="5" />
                      <rect x="181" y="82" width="41" height="10" rx="5" />
                      <rect x="181" y="98" width="41" height="20" rx="5" />
                      <path d="M146 108l7-8 6 4 8-12" />
                    </g>
                    <g className="about-app-module about-app-module-left">
                      <rect x="38" y="68" width="64" height="48" rx="8" />
                      <rect x="48" y="79" width="44" height="5" rx="2.5" />
                      <rect x="48" y="91" width="28" height="5" rx="2.5" />
                      <circle cx="88" cy="102" r="5" />
                    </g>
                    <g className="about-app-module about-app-module-right">
                      <rect x="258" y="68" width="64" height="48" rx="8" />
                      <rect x="268" y="79" width="44" height="5" rx="2.5" />
                      <path d="M268 101l9-7 8 5 11-12 8 5" />
                    </g>
                    <g className="about-app-module about-app-module-top">
                      <rect x="147" y="18" width="66" height="32" rx="7" />
                      <circle cx="158" cy="34" r="5" />
                      <rect x="169" y="29" width="32" height="4" rx="2" />
                      <rect x="169" y="37" width="22" height="3" rx="1.5" />
                    </g>
                    <g className="about-app-module about-app-module-bottom">
                      <rect x="147" y="138" width="66" height="30" rx="7" />
                      <rect x="158" y="147" width="44" height="4" rx="2" />
                      <rect x="158" y="156" width="30" height="4" rx="2" />
                    </g>
                  </svg>
                </div>
                <div className="about-premium-purpose-content">
                  <span>02</span>
                  <h3>Our Mission</h3>
                  <p>
                    To develop reliable digital products that simplify everyday tasks, improve productivity
                    and create meaningful user experiences.
                  </p>
                </div>
              </motion.article>
            </div>
          </div>
        </section>

        <section id="about-products" className="about-premium-products">
          <div className="container">
            <motion.div className="about-premium-products-heading" {...reveal}>
              <div>
                <p className="about-premium-eyebrow">Our products</p>
                <h2>Built for real digital needs</h2>
              </div>
              <Link to="/products">View all products <span aria-hidden="true">↗</span></Link>
            </motion.div>

            <div className="about-premium-products-grid">
              {aboutProducts.filter(Boolean).map((product, index) => (
                <motion.div
                  key={product.id}
                  className="about-premium-product-wrap"
                  initial={reduceMotion ? false : { opacity: 0, y: 16 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, amount: 0.16 }}
                  transition={{
                    duration,
                    delay: reduceMotion ? 0 : index * 0.08,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                >
                  <Link
                    to={`/products/${product.slug}`}
                    className={`about-premium-product-card about-premium-product-card--${product.slug}`}
                    aria-label={`View ${product.name}`}
                  >
                    <div className="about-premium-product-logo">
                      <img
                        src={product.logoPath}
                        alt=""
                        width="180"
                        height="180"
                        loading="lazy"
                        decoding="async"
                      />
                    </div>
                    <div className="about-premium-product-copy">
                      <div>
                        <p>{product.category}</p>
                        <h3>{product.name}</h3>
                        <span className="about-premium-product-description">{product.aboutDescription}</span>
                      </div>
                      <span className={`about-premium-product-status about-premium-product-status--${product.slug}`}>
                        {product.releaseLabel}
                      </span>
                    </div>
                  </Link>
                </motion.div>
              ))}
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}
