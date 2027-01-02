import { useEffect, useState } from 'react'
import { Users } from 'lucide-react'
import { subscribeTechToolsUserStats } from '../lib/techToolsUserStats'
import { formatTechToolsUserCount } from '../lib/techToolsUserStatsCore.mjs'

export default function TechToolsUserCount({ variant = 'card' }) {
  const [snapshot, setSnapshot] = useState({ count: null, status: 'loading' })

  useEffect(() => subscribeTechToolsUserStats(setSnapshot), [])

  const formatted = formatTechToolsUserCount(snapshot.count)
  if (!formatted || snapshot.status === 'unavailable') return null

  if (variant === 'detail') {
    return (
      <div className="tech-tools-user-count tech-tools-user-count--detail" role="status">
        <strong>{formatted}</strong>
        <span><Users size={14} strokeWidth={2} aria-hidden="true" /> Users</span>
      </div>
    )
  }

  return (
    <div className={`tech-tools-user-count tech-tools-user-count--${variant}`} role="status">
      <Users size={variant === 'card' ? 14 : 15} strokeWidth={2} aria-hidden="true" />
      <strong>{formatted}</strong>
      <span>Users</span>
    </div>
  )
}
