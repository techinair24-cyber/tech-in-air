import { supabase, isSupabaseConfigured } from './supabase'

const REFRESH_INTERVAL_MS = 60_000
const subscribers = new Set()
let count = null
let status = 'loading'
let inFlight = null
let refreshStarted = false

function publish(next) {
  count = next.count
  status = next.status
  subscribers.forEach((subscriber) => subscriber({ count, status }))
}

async function fetchCount({ force = false } = {}) {
  if (inFlight) return inFlight
  if (!force && status !== 'loading' && typeof window !== 'undefined') {
    const refreshedAt = fetchCount.refreshedAt || 0
    if (Date.now() - refreshedAt < REFRESH_INTERVAL_MS) return { count, status }
  }

  inFlight = (async () => {
    if (!isSupabaseConfigured || !supabase) {
      publish({ count: null, status: 'unavailable' })
      return { count, status }
    }

    const { data, error } = await supabase.functions.invoke('tech-tools-user-stats', {
      body: {},
    })
    if (!error && Number.isInteger(data?.count) && data.count >= 0) {
      fetchCount.refreshedAt = Date.now()
      publish({ count: data.count, status: 'live' })
    } else {
      publish({ count: null, status: 'unavailable' })
    }
    return { count, status }
  })().finally(() => {
    inFlight = null
  })

  return inFlight
}

export function subscribeTechToolsUserStats(subscriber) {
  subscribers.add(subscriber)
  subscriber({ count, status })
  void fetchCount()

  if (!refreshStarted && typeof window !== 'undefined') {
    refreshStarted = true
    window.setInterval(() => {
      if (document.visibilityState === 'visible') void fetchCount({ force: true })
    }, REFRESH_INTERVAL_MS)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') void fetchCount({ force: true })
    })
  }

  return () => subscribers.delete(subscriber)
}
