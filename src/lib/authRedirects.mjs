export const PRODUCTION_SITE_URL = 'https://tech-in-air.vercel.app'

export function getAuthRedirectUrl(path, currentOrigin) {
  if (typeof path !== 'string' || !path.startsWith('/') || path.startsWith('//')) {
    throw new TypeError('Authentication redirect path must be an internal absolute path.')
  }

  const currentUrl = new URL(currentOrigin)
  const isLocalDevelopment = currentUrl.protocol === 'http:' &&
    ['localhost', '127.0.0.1'].includes(currentUrl.hostname)
  const baseUrl = isLocalDevelopment ? currentUrl.origin : PRODUCTION_SITE_URL

  return new URL(path, baseUrl).toString()
}
