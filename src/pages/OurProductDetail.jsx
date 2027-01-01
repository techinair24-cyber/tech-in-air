import { Link, useParams } from 'react-router-dom'
import { getOurProductBySlug } from '../data/ourProducts'
import AirBusinessLandingPage from '../components/AirBusinessLandingPage'
import ProductDetailExperience from '../components/ProductDetailExperience'
import RelatedProducts from '../components/RelatedProducts'
import NotFoundPage from './NotFound'

export default function OurProductDetail() {
  const { slug } = useParams()
  const product = getOurProductBySlug(slug)

  if (!product) return <NotFoundPage />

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

        {product.id === 'air-business'
          ? <AirBusinessLandingPage product={product} />
          : <ProductDetailExperience product={product} />}

        <RelatedProducts currentProductId={product.id} />
      </div>
    </div>
  )
}
