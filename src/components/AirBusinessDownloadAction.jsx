import { Download } from 'lucide-react'

export default function AirBusinessDownloadAction({ product, className }) {
  const downloadAction = product.actions?.find((action) => action.type === 'download')
  const label = downloadAction?.label || 'Download APK'
  const downloadUrl = product.release?.apkDownloadUrl

  if (!downloadUrl) {
    return (
      <span className={`${className} is-unavailable`} aria-disabled="true">
        {label} unavailable
      </span>
    )
  }

  return (
    <a
      href={downloadUrl}
      download="Air-Business.apk"
      type="application/vnd.android.package-archive"
      className={className}
    >
      {label} <Download size={16} aria-hidden="true" />
    </a>
  )
}
