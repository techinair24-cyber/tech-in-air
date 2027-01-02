import { formatIndianDownloadCount, getDownloadLabel } from './airBusinessDownloadStatsCore.mjs'

const CACHE_KEY = 'tech-in-air:air-business-download-count'
const REFRESH_INTERVAL_MS = 60_000
const subscribers = new Set()

let state = {
  count: null,
  status: 'loading',
  fetchedAt: null,
  requestVersion: 0,
}
let inFlight = null
let refreshTimerStarted = false

function readCachedCount() {
  if (typeof window === 'undefined') return null
  try {
    const cached = JSON.parse(window.localStorage.getItem(CACHE_KEY) || 'null')
    if (!Number.isInteger(cached?.count) || cached.count < 0) return null
    return cached
  } catch {
    return null
  }
}

function writeCachedCount(count, fetchedAt = Date.now()) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(CACHE_KEY, JSON.stringify({ count, fetchedAt }))
  } catch {
    // The in-memory state still preserves the last valid count.
  }
}

function publish(nextState) {
  state = nextState
  subscribers.forEach((subscriber) => subscriber(state))
}

async function fetchCount({ force = false } = {}) {
  if (inFlight) return inFlight

  const cached = readCachedCount()
  if (state.count === null && cached) {
    publish({ ...state, count: cached.count, fetchedAt: cached.fetchedAt, status: 'cached' })
  }

  if (!force && state.count !== null && state.fetchedAt && Date.now() - state.fetchedAt < REFRESH_INTERVAL_MS) {
    return state
  }

  const requestVersion = ++state.requestVersion
  inFlight = (async () => {
    try {
      const response = await fetch('/api/air-business-downloads', {
        headers: { Accept: 'application/json' },
      })
      if (!response.ok) throw new Error(`Download statistics request failed (${response.status})`)
      const data = await response.json()
      if (!Number.isInteger(data?.count) || data.count < 0) {
        throw new Error('Download statistics response was invalid')
      }

      const count = data.count
      const fetchedAt = Number.isFinite(data.fetchedAt) ? data.fetchedAt : Date.now()
      const status = data.stale ? 'stale' : 'live'
      writeCachedCount(count, fetchedAt)
      if (requestVersion === state.requestVersion) {
        publish({ count, fetchedAt, status, requestVersion })
      }
      return state
    } catch {
      const fallback = readCachedCount()
      if (fallback && requestVersion === state.requestVersion) {
        publish({ ...state, count: fallback.count, fetchedAt: fallback.fetchedAt, status: 'stale', requestVersion })
      } else if (state.count === null && requestVersion === state.requestVersion) {
        publish({ count: null, fetchedAt: null, status: 'error', requestVersion })
      }
      return state
    } finally {
      inFlight = null
    }
  })()

  return inFlight
}

export function subscribeAirBusinessDownloadStats(subscriber) {
  subscribers.add(subscriber)
  subscriber(state)
  void fetchCount()
  if (!refreshTimerStarted && typeof window !== 'undefined') {
    refreshTimerStarted = true
    window.setInterval(() => {
      if (document.visibilityState === 'visible') void fetchCount({ force: true })
    }, REFRESH_INTERVAL_MS)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void fetchCount({ force: true })
    })
    window.addEventListener('tech-in-air:public-content-refresh', () => {
      if (document.visibilityState === 'visible') void fetchCount({ force: true })
    })
  }
  return () => subscribers.delete(subscriber)
}

export function refreshAirBusinessDownloadStats() {
  return fetchCount({ force: true })
}

export function scheduleAirBusinessDownloadRefresh() {
  if (typeof window === 'undefined') return
  window.setTimeout(() => void refreshAirBusinessDownloadStats(), 2_000)
  window.setTimeout(() => void refreshAirBusinessDownloadStats(), 12_000)
}

export function getAirBusinessDownloadStatusText(count, status) {
  if (count === null) return 'Download count unavailable'
  if (status === 'stale' || status === 'cached') return `${formatIndianDownloadCount(count)} ${getDownloadLabel(count)} (last updated)`
  return `${formatIndianDownloadCount(count)} ${getDownloadLabel(count)}`
}
