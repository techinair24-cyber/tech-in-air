import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { Download } from 'lucide-react'
import { formatIndianDownloadCount, getDownloadLabel } from '../lib/airBusinessDownloadStatsCore.mjs'
import { subscribeAirBusinessDownloadStats } from '../lib/airBusinessDownloadStats'

export default function AirBusinessDownloadCounter() {
  const reduceMotion = useReducedMotion()
  const [snapshot, setSnapshot] = useState({ count: null, status: 'loading', fetchedAt: null })
  const [displayCount, setDisplayCount] = useState(0)
  const previousCountRef = useRef(0)
  const animationFrameRef = useRef(null)

  useEffect(() => subscribeAirBusinessDownloadStats(setSnapshot), [])

  useEffect(() => {
    if (snapshot.count === null) return

    if (reduceMotion) {
      previousCountRef.current = snapshot.count
      setDisplayCount(snapshot.count)
      return
    }

    const start = previousCountRef.current
    const end = snapshot.count
    if (start === end) {
      setDisplayCount(end)
      return
    }

    if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current)
    const startedAt = performance.now()
    const duration = Math.min(1400, Math.max(650, Math.abs(end - start) * 8))

    const animate = (now) => {
      const progress = Math.min(1, (now - startedAt) / duration)
      const eased = 1 - Math.pow(1 - progress, 3)
      setDisplayCount(Math.round(start + (end - start) * eased))
      if (progress < 1) {
        animationFrameRef.current = requestAnimationFrame(animate)
      } else {
        previousCountRef.current = end
        animationFrameRef.current = null
      }
    }

    animationFrameRef.current = requestAnimationFrame(animate)
    return () => {
      if (animationFrameRef.current) cancelAnimationFrame(animationFrameRef.current)
    }
  }, [snapshot.count, reduceMotion])

  const isStale = snapshot.status === 'stale' || snapshot.status === 'cached'
  const isLoading = snapshot.count === null
  const formattedCount = formatIndianDownloadCount(isLoading ? 0 : displayCount)

  return (
    <div
      className={`air-business-download-counter${isStale ? ' is-stale' : ''}${isLoading ? ' is-loading' : ''}`}
      role="status"
      aria-label={isLoading
        ? 'Loading download count'
        : `${formatIndianDownloadCount(snapshot.count)} ${getDownloadLabel(snapshot.count)}${isStale ? ', showing the last valid count' : ''}`}
    >
      <span className="air-business-download-counter-dot" aria-hidden="true" />
      <Download className="air-business-download-counter-icon" size={15} strokeWidth={2} aria-hidden="true" />
      <span className="air-business-download-counter-value" aria-hidden="true">{formattedCount}</span>
      <span className="air-business-download-counter-label" aria-hidden="true">
        {snapshot.count === null ? 'Loading Downloads' : getDownloadLabel(snapshot.count)}
      </span>
    </div>
  )
}
