import React, { useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'

const OPENING_SEEN_KEY = 'tia-opening-seen'
const OPENING_DURATION_MS = 1600
const EXIT_REMOVAL_BUFFER_MS = 350
const OPENING_FALLBACK_MS = 2600

export default function OpeningAnimation() {
  const [visible, setVisible] = useState(false)
  const [forceRemoved, setForceRemoved] = useState(false)

  useEffect(() => {
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let alreadySeen = false

    try {
      alreadySeen = Boolean(sessionStorage.getItem(OPENING_SEEN_KEY))
    } catch {
      alreadySeen = false
    }

    if (alreadySeen) return undefined

    setVisible(true)

    let dismissed = false
    function markSeen() {
      try {
        sessionStorage.setItem(OPENING_SEEN_KEY, '1')
      } catch {
        // The animation must still dismiss when session storage is unavailable.
      }
    }

    function dismiss() {
      if (dismissed) return
      dismissed = true
      setVisible(false)
      markSeen()
    }

    const openingDuration = reduceMotion ? 300 : OPENING_DURATION_MS
    const timer = window.setTimeout(
      dismiss,
      openingDuration
    )
    const removalTimer = window.setTimeout(
      () => setForceRemoved(true),
      openingDuration + (reduceMotion ? 0 : EXIT_REMOVAL_BUFFER_MS)
    )
    const fallbackTimer = window.setTimeout(
      () => {
        dismiss()
        setForceRemoved(true)
      },
      OPENING_FALLBACK_MS
    )

    return () => {
      window.clearTimeout(timer)
      window.clearTimeout(removalTimer)
      window.clearTimeout(fallbackTimer)
    }
  }, [])

  if (forceRemoved) return null

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          className="fixed inset-0 z-[100] grid place-items-center bg-[var(--bg)]"
          aria-label="Tech in Air"
        >
          <motion.img
            src="/Logo/Tech%20in%20Air%20Logo.png"
            alt="Tech in Air"
            initial={{ opacity: 0, scale: 0.98 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.55, ease: 'easeOut' }}
            className="h-28 w-72 object-contain sm:h-32 sm:w-96"
          />
        </motion.div>
      )}
    </AnimatePresence>
  )
}
