export function isAuthenticatedCustomer(user, profile) {
  return Boolean(
    user?.id &&
    typeof user.email_confirmed_at === 'string' &&
    user.app_metadata?.role !== 'admin' &&
    profile?.id === user.id
  )
}
