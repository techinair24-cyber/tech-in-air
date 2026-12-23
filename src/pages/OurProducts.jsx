import { motion, useReducedMotion } from 'framer-motion'
import { ourProducts, ourProductsSummary } from '../data/ourProducts'
import OurProductsCard from '../components/OurProductsCard'

export default function OurProducts() {
  const reduceMotion = useReducedMotion()

  return (
    <div className="our-products-page">
      <section className="our-products-hero">
        <div className="container our-products-hero-inner">
          <motion.div
            initial={reduceMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.5 }}
          >
            <p className="our-products-eyebrow">INNOVATION BY TECH IN AIR</p>
            <h1>Our Products</h1>
            <p className="our-products-tagline">Innovate. Create. Experience.</p>
            <p className="our-products-description">
              From everyday productivity to artificial intelligence and immersive gaming, discover the products we are building for tomorrow.
            </p>
          </motion.div>
          <motion.div
            className="our-products-overview"
            initial={reduceMotion ? false : { opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.45, delay: reduceMotion ? 0 : 0.12 }}
            aria-label="Product overview"
          >
            <div><strong>{ourProductsSummary.total}</strong><span>Products</span></div>
            <div><strong>{ourProductsSummary.launched}</strong><span>Launched</span></div>
            <div><strong>{ourProductsSummary.inDevelopment}</strong><span>Under Development</span></div>
          </motion.div>
        </div>
      </section>
      <section className="our-products-showcase">
        <div className="container">
          <div className="our-products-grid">
            {[...ourProducts].sort((a, b) => a.displayOrder - b.displayOrder).map((product, index) => (
              <OurProductsCard key={product.id} product={product} index={index} />
            ))}
          </div>
        </div>
      </section>
    </div>
  )
}
