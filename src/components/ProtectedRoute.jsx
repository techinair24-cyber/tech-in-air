import { Navigate, useLocation } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function ProtectedRoute({ children, requireVerified = true }) {
  const { loading, user, isVerified } = useAuth()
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
  if (requireVerified && !isVerified) {
    return <Navigate to="/verify-email" replace state={{ email: user.email }} />
  }
  return children
}
