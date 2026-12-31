
import { useEffect } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Routes, Route, useLocation, Navigate } from 'react-router-dom'
import { getPageAnchorFromHash } from './lib/authUrlFragment.mjs'
import Navbar from './components/Navbar'
import Footer from './components/Footer'
import Home from './pages/Home'
import AboutPage from './pages/About'
import ServicesPage from './pages/Services'
import ProjectsPage from './pages/Projects'
import ProjectDetail from './pages/ProjectDetail'
import ProcessPage from './pages/Process'
import ContactPage from './pages/Contact'
import CustomerReviewEdit from './pages/CustomerReviewEdit'
import LegalPage from './pages/LegalPage'
import NotFoundPage from './pages/NotFound'
import BusinessSolutionsPage from './pages/BusinessSolutions'
import BusinessServiceDetailPage from './pages/BusinessServiceDetail'
import QuotationPage from './pages/Quotation'
import TechieChatbot from './components/TechieChatbot'
import ReviewsPage from './pages/Reviews'
import SeoMetadata from './components/SeoMetadata'
import { buildTechieContext } from './data/chatbotContext'
import OpeningAnimation from './components/OpeningAnimation'
import PublicAnnouncementBanner from './components/PublicAnnouncementBanner'
import PublicOfferBanner from './components/PublicOfferBanner'
import WishlistHeartBurst from './components/WishlistHeartBurst'
import PublishedPage from './pages/PublishedPage'
import StorePage from './pages/Store'
import StoreProductDetails from './pages/StoreProductDetails'
import StoreCart from './pages/StoreCart'
import StoreWishlist from './pages/StoreWishlist'
import StoreCheckout from './pages/StoreCheckout'
import StoreOrderConfirmation from './pages/StoreOrderConfirmation'
import StoreOrders from './pages/StoreOrders'
import CreateAccount from './pages/CreateAccount'
import Login from './pages/Login'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import VerifyEmail from './pages/VerifyEmail'
import CustomerDashboard from './pages/CustomerDashboard'
import CustomerOrders from './pages/CustomerOrders'
import CustomerProfile from './pages/CustomerProfile'
import CustomerSecurity from './pages/CustomerSecurity'
import ClaimPreviousOrder from './pages/ClaimPreviousOrder'
import CustomerReceipt from './pages/CustomerReceipt'
import ProtectedRoute from './components/ProtectedRoute'
import NewYearEdition, { NewYearGreetingBanner } from './components/NewYearEdition'
import { seasonalConfig } from './data/seasonalConfig'
import OurProducts from './pages/OurProducts'
import OurProductDetail from './pages/OurProductDetail'

export default function App() {
  const location = useLocation()

  useEffect(() => {
    const anchor = getPageAnchorFromHash(location.hash)
    if (anchor) {
      window.requestAnimationFrame(() => {
        document.getElementById(anchor)?.scrollIntoView({
          behavior: 'smooth',
          block: 'start'
        })
      })
    } else if (!location.hash) {
      window.scrollTo({
        top: 0,
        left: 0,
        behavior: 'auto'
      })
    }
  }, [location.pathname, location.hash])

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      window.dispatchEvent(
        new Event('tech-in-air:public-content-refresh')
      )
    }, 60_000)

    return () => window.clearInterval(intervalId)
  }, [])

  return (
    <div className={`public-site min-h-screen bg-[var(--bg)] text-[var(--foreground)] transition-colors duration-200${seasonalConfig.enabled ? ' new-year-edition-active' : ''}`}>
      <NewYearEdition suppressParticles={location.pathname === '/about'} />
      <OpeningAnimation />
      <WishlistHeartBurst />
      <SeoMetadata />
      <Navbar />

      <main className="pt-24 md:pt-28">
        {seasonalConfig.enabled && location.pathname === '/' && (
          <div className="new-year-home-banner">
            <NewYearGreetingBanner />
          </div>
        )}
        <PublicAnnouncementBanner />
        <PublicOfferBanner />

        <AnimatePresence mode="wait">
          <motion.div
            key={location.pathname}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{
              duration: 0.22,
              ease: 'easeOut'
            }}
          >
            <Routes location={location}>
              <Route path="/" element={<Home />} />
              <Route path="/about" element={<AboutPage />} />
              <Route path="/services" element={<ServicesPage />} />

              <Route
                path="/business-solutions"
                element={<BusinessSolutionsPage />}
              />

              <Route
                path="/business-solutions/quotation"
                element={<QuotationPage />}
              />

              <Route
                path="/business-solutions/:serviceSlug"
                element={<BusinessServiceDetailPage />}
              />

              <Route path="/projects" element={<ProjectsPage />} />
              <Route path="/projects/:id" element={<ProjectDetail />} />
              <Route path="/products" element={<OurProducts />} />
              <Route path="/products/air-tools" element={<Navigate to="/products/tech-tools" replace />} />
              <Route path="/products/:slug" element={<OurProductDetail />} />

              {/* Tech in Air Store */}
              <Route path="/store" element={<StorePage />} />
              <Route
                path="/store/product/:slug"
                element={<StoreProductDetails />}
              />
              <Route
                path="/store/cart"
                element={<StoreCart />}
              />
              <Route
                path="/store/wishlist"
                element={<StoreWishlist />}
              />
              <Route
                path="/store/checkout"
                element={<StoreCheckout />}
              />
              <Route
                path="/store/orders"
                element={<StoreOrders />}
              />
              <Route
                path="/store/order/:orderNumber"
                element={<StoreOrderConfirmation />}
              />
              <Route path="/create-account" element={<CreateAccount />} />
              <Route path="/login" element={<Login />} />
              <Route path="/forgot-password" element={<ForgotPassword />} />
              <Route path="/reset-password" element={<ResetPassword />} />
              <Route path="/verify-email" element={<VerifyEmail />} />
              <Route path="/account" element={<ProtectedRoute><CustomerDashboard /></ProtectedRoute>} />
              <Route path="/account/profile" element={<ProtectedRoute><CustomerProfile /></ProtectedRoute>} />
              <Route path="/account/security" element={<ProtectedRoute><CustomerSecurity /></ProtectedRoute>} />
              <Route path="/account/orders" element={<ProtectedRoute><CustomerOrders /></ProtectedRoute>} />
              <Route path="/account/orders/:orderNumber" element={<ProtectedRoute><CustomerOrders /></ProtectedRoute>} />
              <Route path="/account/receipt/:orderNumber" element={<ProtectedRoute><CustomerReceipt /></ProtectedRoute>} />
              <Route path="/account/claim-order" element={<ProtectedRoute><ClaimPreviousOrder /></ProtectedRoute>} />

              <Route path="/process" element={<ProcessPage />} />
              <Route path="/contact" element={<ContactPage />} />
              <Route path="/reviews" element={<ReviewsPage />} />

              <Route
                path="/privacy-policy"
                element={<LegalPage page="privacyPolicy" />}
              />

              <Route
                path="/terms-and-conditions"
                element={<LegalPage page="termsAndConditions" />}
              />
              <Route
                path="/no-refund-cancellation-policy"
                element={<LegalPage page="noRefundAndCancellationPolicy" />}
              />

              <Route
                path="/review/edit"
                element={<CustomerReviewEdit />}
              />

              <Route path="/admin/*" element={<NotFoundPage />} />
              <Route path="*" element={<PublishedPage />} />
            </Routes>
          </motion.div>
        </AnimatePresence>
      </main>

      <Footer />
      <TechieChatbot context={buildTechieContext} />
    </div>
  )
}
