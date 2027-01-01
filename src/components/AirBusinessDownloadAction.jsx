import { Download } from 'lucide-react'

export default function AirBusinessDownloadAction({ product, className }) {
  const downloadAction = product.actions?.find((action) => action.type === 'download')
  const label = downloadAction?.label || 'Download APK'
  const downloadUrl = product.release?.apkDownloadUrl

  return (
    <div className={`air-business-download-control${downloadUrl ? '' : ' is-unavailable'}`}>
      {downloadUrl ? (
        <a
          href={downloadUrl}
          download="Air-Business.apk"
          type="application/vnd.android.package-archive"
          className={className}
        >
          {label} <Download size={16} aria-hidden="true" />
        </a>
      ) : (
        <>
          <button type="button" disabled className={`${className} is-unavailable`}>
            {label} <Download size={16} aria-hidden="true" />
          </button>
          <span className="air-business-download-status" role="status">
            Download temporarily unavailable
          </span>
        </>
      )}
    </div>
  )
}
