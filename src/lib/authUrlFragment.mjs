const authFragmentParameters = [
  'access_token',
  'refresh_token',
  'provider_token',
  'provider_refresh_token',
  'token_type',
  'code',
  'state',
  'expires_in',
  'expires_at',
  'error',
  'error_code',
  'error_description'
]

export function getPageAnchorFromHash(hash) {
  if (typeof hash !== 'string' || !hash.startsWith('#') || hash.length === 1) {
    return null
  }

  const fragment = hash.slice(1)
  const parameters = new URLSearchParams(fragment)
  if (authFragmentParameters.some((parameter) => parameters.has(parameter))) {
    return null
  }

  try {
    return decodeURIComponent(fragment)
  } catch {
    return null
  }
}
