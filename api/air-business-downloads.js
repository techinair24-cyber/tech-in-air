const { sumAirBusinessApkDownloads } = require('./airBusinessDownloadsCore.cjs')

const CACHE_TTL_MS = 120_000
let sharedCache = null

function jsonResponse(res, body, status = 200) {
  res.setHeader('Access-Control-Allow-Origin', '*')
  res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=120')
  res.setHeader('Content-Type', 'application/json')
  return res.status(status).json(body)
}

async function fetchGithubReleases() {
  const releases = []
  let page = 1

  while (page <= 100) {
    const headers = {
      Accept: 'application/vnd.github+json',
      'User-Agent': 'tech-in-air-air-business-counter',
    }
    if (process.env.GITHUB_TOKEN) {
      headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`
    }

    const response = await fetch(
      `https://api.github.com/repos/techinair24-cyber/air-business-releases/releases?per_page=100&page=${page}`,
      { headers },
    )

    if (!response.ok) {
      const remaining = response.headers.get('x-ratelimit-remaining')
      const reset = response.headers.get('x-ratelimit-reset')
      const error = new Error(`GitHub releases request failed (${response.status})`)
      error.status = response.status
      error.remaining = remaining === null ? null : Number(remaining)
      error.reset = reset === null ? null : Number(reset) * 1000
      throw error
    }

    const batch = await response.json()
    if (!Array.isArray(batch) || batch.length === 0) break
    releases.push(...batch)
    if (batch.length < 100) break
    page += 1
  }

  return releases
}

module.exports = async function handler(req, res) {
  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*')
    res.setHeader('Access-Control-Allow-Methods', 'GET, OPTIONS')
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type')
    return res.status(204).end()
  }
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET, OPTIONS')
    return jsonResponse(res, { error: 'Method not allowed.' }, 405)
  }

  const now = Date.now()
  if (sharedCache && now - sharedCache.fetchedAt < CACHE_TTL_MS) {
    return jsonResponse(res, {
      count: sharedCache.count,
      fetchedAt: sharedCache.fetchedAt,
      stale: false,
    })
  }

  if (sharedCache?.rateLimitResetAt && sharedCache.rateLimitRemaining === 0
    && now < sharedCache.rateLimitResetAt) {
    return jsonResponse(res, {
      count: sharedCache.count,
      fetchedAt: sharedCache.fetchedAt,
      stale: true,
    })
  }

  try {
    const releases = await fetchGithubReleases()
    const count = sumAirBusinessApkDownloads(releases)
    sharedCache = {
      count,
      fetchedAt: now,
      stale: false,
      rateLimitRemaining: null,
      rateLimitResetAt: null,
    }
    return jsonResponse(res, { count, fetchedAt: now, stale: false })
  } catch (error) {
    if (sharedCache) {
      if (Number.isInteger(error.remaining) && error.remaining === 0
        && Number.isFinite(error.reset)) {
        sharedCache.rateLimitRemaining = 0
        sharedCache.rateLimitResetAt = error.reset
      }
      return jsonResponse(res, {
        count: sharedCache.count,
        fetchedAt: sharedCache.fetchedAt,
        stale: true,
      })
    }
    return jsonResponse(res, { count: null, stale: true, error: 'Download count unavailable.' }, 503)
  }
}
