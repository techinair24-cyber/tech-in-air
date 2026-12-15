import { isSupabaseConfigured, supabase } from './supabase'

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/

let razorpayScriptPromise = null

export async function invokeStoreFunction(name, { body = {}, headers = {} } = {}) {
  if (!isSupabaseConfigured || !supabase) {
    return {
      data: null,
      error: new Error('Secure Store checkout is not configured.')
    }
  }
  return supabase.functions.invoke(name, { body, headers })
}

export function loadRazorpayCheckoutScript() {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return Promise.reject(new Error('Payment checkout is not available in this browser.'))
  }
  if (window.Razorpay) return Promise.resolve(window.Razorpay)
  if (razorpayScriptPromise) return razorpayScriptPromise

  razorpayScriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(
      'script[data-tia-razorpay-checkout="true"]'
    )
    const script = existing || document.createElement('script')

    function loaded() {
      if (window.Razorpay) {
        resolve(window.Razorpay)
      } else {
        razorpayScriptPromise = null
        reject(new Error('Secure payment checkout could not be loaded.'))
      }
    }

    function failed() {
      razorpayScriptPromise = null
      reject(new Error('Secure payment checkout could not be loaded.'))
    }

    script.addEventListener('load', loaded, { once: true })
    script.addEventListener('error', failed, { once: true })
    if (!existing) {
      script.src = 'https://checkout.razorpay.com/v1/checkout.js'
      script.async = true
      script.dataset.tiaRazorpayCheckout = 'true'
      document.head.appendChild(script)
    }
  })

  return razorpayScriptPromise
}

function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32))
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replace(/=+$/, '')
}

async function digestEntries(entries) {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(JSON.stringify(entries))
  )
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('')
}

export async function getCheckoutAttemptTokens(items, couponCode = '') {
  const fingerprint = await digestEntries(
    couponCode
      ? { items, couponCode: couponCode.trim().toUpperCase() }
      : items
  )
  const storageKey = `tia-store-checkout-v1:${fingerprint}`

  let existing
  try {
    existing = sessionStorage.getItem(storageKey)
  } catch {
    throw new Error('Secure checkout state is unavailable in this browser session.')
  }
  if (existing) {
    try {
      const parsed = JSON.parse(existing)
      if (
        TOKEN_PATTERN.test(parsed?.idempotencyKey || '') &&
        TOKEN_PATTERN.test(parsed?.accessToken || '') &&
        parsed.idempotencyKey !== parsed.accessToken
      ) return parsed
    } catch {
      try {
        sessionStorage.removeItem(storageKey)
      } catch {
        throw new Error('Secure checkout state could not be reset.')
      }
    }
  }

  const tokens = {
    idempotencyKey: randomToken(),
    accessToken: randomToken()
  }
  if (tokens.idempotencyKey === tokens.accessToken) {
    return getCheckoutAttemptTokens(items, couponCode)
  }
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(tokens))
  } catch {
    throw new Error('Secure checkout state could not be saved for payment retries.')
  }
  return tokens
}

export function storeOrderAccessToken(orderNumber, accessToken) {
  if (
    typeof orderNumber !== 'string' ||
    !/^TIA-[A-F0-9]{32}$/.test(orderNumber) ||
    !TOKEN_PATTERN.test(accessToken)
  ) {
    throw new Error('The secure order reference is invalid.')
  }
  try {
    sessionStorage.setItem(`tia-store-order-access:${orderNumber}`, accessToken)
  } catch {
    throw new Error('Secure order status cannot be saved for this browser session.')
  }
}

export function getStoreOrderAccessToken(orderNumber) {
  if (
    typeof orderNumber !== 'string' ||
    !/^TIA-[A-F0-9]{32}$/.test(orderNumber)
  ) return null
  try {
    const token = sessionStorage.getItem(`tia-store-order-access:${orderNumber}`)
    return token && TOKEN_PATTERN.test(token) ? token : null
  } catch {
    return null
  }
}

export function getSavedStoreOrderNumbers() {
  const storagePrefix = 'tia-store-order-access:'
  const orderNumbers = new Set()
  try {
    for (let index = 0; index < sessionStorage.length; index += 1) {
      const key = sessionStorage.key(index)
      if (typeof key !== 'string' || !key.startsWith(storagePrefix)) continue
      const orderNumber = key.slice(storagePrefix.length)
      const token = sessionStorage.getItem(key)
      if (
        /^TIA-[A-F0-9]{32}$/.test(orderNumber) &&
        typeof token === 'string' &&
        TOKEN_PATTERN.test(token)
      ) orderNumbers.add(orderNumber)
    }
  } catch {
    throw new Error('Secure saved order access cannot be read in this browser session.')
  }
  return Array.from(orderNumbers)
}
