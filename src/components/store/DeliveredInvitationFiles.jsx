import { Download, FileText } from 'lucide-react'

function formatFileSize(size) {
  return size < 1024 * 1024
    ? `${Math.max(1, Math.round(size / 1024))} KB`
    : `${(size / (1024 * 1024)).toFixed(1)} MB`
}

export default function DeliveredInvitationFiles({
  files = [],
  loading = false,
  error = '',
  hasInvitationItems = false
}) {
  if (loading) {
    return <p className="mt-4 text-sm text-[var(--muted)]" role="status">Loading your secure digital artwork…</p>
  }
  if (error) {
    return <p className="mt-4 rounded-xl border border-red-500/25 bg-red-500/[0.06] p-3 text-sm text-red-700 dark:text-red-300" role="alert">{error}</p>
  }
  if (!hasInvitationItems) return null
  if (files.length === 0) {
    return (
      <p className="mt-4 rounded-xl border border-amber-500/25 bg-amber-500/[0.06] p-3 text-sm text-[var(--muted)]" role="status">
        No verified final digital artwork is available for this order yet. Contact support for assistance.
      </p>
    )
  }

  return (
    <section className="mt-5 space-y-4" aria-label="Delivered digital artwork">
      <h2 className="font-bold">Your delivered digital artwork</h2>
      {files.map((file, index) => (
        <article key={`${file.productId}-${file.fileName}-${index}`} className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0">
              <p className="break-words font-semibold">{file.productName}{file.eventTitle ? ` · ${file.eventTitle}` : ''}</p>
              <p className="mt-1 flex items-center gap-1.5 break-all text-xs text-[var(--muted)]">
                <FileText size={13} aria-hidden="true" /> {file.fileName} · {formatFileSize(file.fileSizeBytes)}
              </p>
            </div>
            <a
              href={file.downloadUrl}
              className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-xl bg-[var(--primary-button-bg)] px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Download size={15} aria-hidden="true" /> Download
            </a>
          </div>
          <div className="mt-4 overflow-hidden rounded-xl border border-[var(--border)] bg-black/5">
            {file.contentType.startsWith('image/') ? (
              <img src={file.previewUrl} alt={`Delivered ${file.productName}`} loading="lazy" className="mx-auto max-h-[70vh] max-w-full object-contain" />
            ) : file.contentType === 'video/mp4' ? (
              <video src={file.previewUrl} controls playsInline preload="metadata" className="max-h-[70vh] w-full" aria-label={`Delivered ${file.productName} video`} />
            ) : (
              <a href={file.previewUrl} target="_blank" rel="noopener noreferrer" className="block p-4 text-sm font-semibold text-blue-600 underline">
                Open secure PDF preview
              </a>
            )}
          </div>
          <p className="mt-2 text-[11px] leading-5 text-[var(--muted)]">
            Secure links expire after 15 minutes. Reopen or refresh this order to request new links.
          </p>
        </article>
      ))}
    </section>
  )
}
