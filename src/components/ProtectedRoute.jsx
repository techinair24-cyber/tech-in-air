import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function ProtectedRoute({ children, requireVerified = true }) {
  const {
    loading,
    user,
    isVerified,
    isCustomer,
    requiresCustomerSetup,
    profileLoadError
  } = useAuth()
  const location = useLocation()

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-20" role="status">
        Loading your account…
      </div>
    )
  }
  if (!user) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  if (user.app_metadata?.role === 'admin') {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  if (requireVerified && !isVerified) {
    return <Navigate to="/verify-email" replace state={{ email: user.email }} />
  }
  if (profileLoadError) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <p role="alert" className="text-sm text-red-600">
          Your customer profile could not be loaded. Please sign in again.
        </p>
        <Link to="/login" className="primary-button mt-5 inline-flex">Go to Login</Link>
      </div>
    )
  }
  if (!isCustomer) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  if (requiresCustomerSetup) {
    return <Navigate to="/create-account" replace state={{ from: location.pathname }} />
  }
  return children
}
