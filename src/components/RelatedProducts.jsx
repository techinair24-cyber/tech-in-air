import { ArrowRight } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getRelatedOurProducts } from '../data/ourProducts'
import ProductLogo from './ProductLogo'

export default function RelatedProducts({ currentProductId }) {
  const products = getRelatedOurProducts(currentProductId)

  return (
    <section className="related-products" aria-labelledby="related-products-heading">
      <h2 id="related-products-heading">Explore Our Other Products</h2>
      <div className="related-products-grid">
        {products.map((product) => (
          <Link
            key={product.id}
            to={`/products/${product.slug}`}
            className={`related-product-card related-product-card--${product.id}`}
          >
            <div className={`related-product-logo related-product-logo--${product.id}`}>
              <ProductLogo product={product} />
            </div>
            <div className="related-product-copy">
              <span className={`related-product-status ${product.status === 'Launched' ? 'is-launched' : 'is-development'}`}>
                {product.status}
              </span>
              {product.releaseLabel !== product.status && (
                <span className="related-product-release">{product.releaseLabel}</span>
              )}
              <h3>{product.name}</h3>
              <span className="related-product-link">
                View Details <ArrowRight size={15} aria-hidden="true" />
              </span>
            </div>
          </Link>
        ))}
      </div>
    </section>
  )
}
