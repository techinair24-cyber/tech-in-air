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

const authCallbackParameters = new Set([
  ...authFragmentParameters,
  'token_hash',
  'flow_id'
])

export function isAuthCallbackUrl(value) {
  let url
  try {
    url = new URL(value, 'https://auth-callback.invalid')
  } catch {
    return false
  }

  return [...url.searchParams.keys()].some((parameter) =>
    authCallbackParameters.has(parameter)
  ) || Boolean(url.hash && hasAuthParameters(url.hash.slice(1)))
}

export function shouldCleanAuthCallback(event, session, value) {
  return Boolean(session?.user) ||
    (event === 'INITIAL_SESSION' && isAuthCallbackUrl(value))
}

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

function hasAuthParameters(value) {
  const parameters = new URLSearchParams(value)
  return [...parameters.keys()].some((parameter) =>
    authCallbackParameters.has(parameter)
  )
}

export function cleanAuthCallbackUrl(value) {
  const url = new URL(value)
  let changed = false

  for (const parameter of [...url.searchParams.keys()]) {
    if (authCallbackParameters.has(parameter)) {
      url.searchParams.delete(parameter)
      changed = true
    }
  }

  if (url.hash && hasAuthParameters(url.hash.slice(1))) {
    url.hash = ''
    changed = true
  }

  return changed
    ? `${url.pathname}${url.search}${url.hash}`
    : null
}
