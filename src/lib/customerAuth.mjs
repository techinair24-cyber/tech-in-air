export function isAuthenticatedCustomer(user, profile) {
  return Boolean(
    user?.id &&
    typeof user.email_confirmed_at === 'string' &&
    user.app_metadata?.role !== 'admin' &&
    profile?.id === user.id
  )
}

export function isGoogleOAuthUser(user) {
  return user?.app_metadata?.provider === 'google' ||
    user?.identities?.some((identity) => identity.provider === 'google') === true
}

export function requiresGoogleCustomerSetup(user, profile) {
  if (!isGoogleOAuthUser(user)) return false

  const fullName = typeof profile?.fullName === 'string'
    ? profile.fullName.trim()
    : ''
  const mobilePhone = typeof profile?.mobilePhone === 'string'
    ? profile.mobilePhone.trim()
    : ''
  const hasValidPhone = /^\+[1-9]\d{7,14}$/.test(mobilePhone)
  const metadata = user.user_metadata || {}

  return fullName.length < 2 ||
    fullName === 'Customer' ||
    !hasValidPhone ||
    metadata.customer_terms_accepted !== true ||
    metadata.customer_privacy_accepted !== true
}

export function getCustomerRouteStatus(auth, requireVerified = true) {
  if (auth.loading) return 'loading'
  if (!auth.user || auth.user.app_metadata?.role === 'admin') return 'login'
  if (requireVerified && !auth.isVerified) return 'verify'
  if (auth.profileLoadError) return 'profile-error'
  if (!auth.isCustomer) return 'login'
  if (auth.requiresCustomerSetup) return 'setup'
  return 'allowed'
}
