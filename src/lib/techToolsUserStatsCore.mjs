export function formatTechToolsUserCount(value) {
  if (!Number.isInteger(value) || value < 0) return null
  return new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(value)
}
