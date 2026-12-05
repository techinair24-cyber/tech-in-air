import { Link, Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { getCustomerRouteStatus } from '../lib/customerAuth.mjs'

export default function ProtectedRoute({ children, requireVerified = true }) {
  const auth = useAuth()
  const location = useLocation()
  const routeStatus = getCustomerRouteStatus(auth, requireVerified)

  if (routeStatus === 'loading') {
    return (
      <div className="mx-auto max-w-7xl px-4 py-20" role="status">
        Loading your account…
      </div>
    )
  }
  if (routeStatus === 'login') {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />
  }
  if (routeStatus === 'verify') {
    return <Navigate to="/verify-email" replace state={{ email: auth.user.email }} />
  }
  if (routeStatus === 'profile-error') {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center">
        <p role="alert" className="text-sm text-red-600">
          Your customer profile could not be loaded. Please sign in again.
        </p>
        <button type="button" onClick={auth.refreshProfile} className="mt-5 rounded-xl border border-[var(--border)] px-4 py-3 text-sm font-semibold">Retry</button>
        <Link to="/login" className="primary-button mt-5 inline-flex">Go to Login</Link>
      </div>
    )
  }
  if (routeStatus === 'setup') {
    return <Navigate to="/create-account" replace state={{ from: location.pathname }} />
  }
  return children
}
