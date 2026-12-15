import { useState } from 'react'
import { FileText, Trash2, Upload } from 'lucide-react'

import {
  formatStoreCustomerDocumentSize,
  getStoreCustomerDocumentError,
  getStoreCustomerDocumentMimeType,
  hashStoreCustomerDocument,
  MAX_STORE_CUSTOMER_DOCUMENTS
} from '../../lib/storeCustomerDocuments.mjs'

const servicePrompts = {
  'career-fresher-resume':
    'Share your education, qualifications, skills, experience, achievements, target role, and preferred resume market.',
  'career-linkedin-profile-services':
    'Share your LinkedIn profile URL, target roles, headline or summary preferences, skills, and experience to highlight.',
  'career-resume-review-update-services':
    'Describe what you would like reviewed or updated, your target roles, relevant experience, and any special instructions.'
}

export default function StoreCustomerInputs({
  productId,
  serviceName,
  customerRequirements,
  customerDocuments,
  filesById,
  otherDocumentCount = 0,
  duplicateDocuments = [],
  onRequirementsChange,
  onRequirementsBlur,
  onDocumentsChange
}) {
  const [documentError, setDocumentError] = useState('')
  const [isValidating, setIsValidating] = useState(false)
  const documents = Array.isArray(customerDocuments) ? customerDocuments : []
  const availableFiles = filesById instanceof Map ? filesById : new Map()
  const selectedCount = otherDocumentCount + documents.length
  const remainingSlots = Math.max(
    0,
    MAX_STORE_CUSTOMER_DOCUMENTS - selectedCount
  )

  async function handleFileSelection(event) {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    if (files.length === 0) return

    setIsValidating(true)
    const nextDocuments = [...documents]
    const nextFiles = new Map(availableFiles)
    const errors = []

    for (const file of files) {
      const validationError = getStoreCustomerDocumentError(
        file,
        otherDocumentCount + nextDocuments.length
      )
      if (validationError) {
        errors.push(`${file.name}: ${validationError}`)
        continue
      }

      const contentType = getStoreCustomerDocumentMimeType(file.name)
      let contentSha256
      try {
        contentSha256 = await hashStoreCustomerDocument(file)
      } catch {
        errors.push(`${file.name}: The file could not be checked. Try selecting it again.`)
        continue
      }

      const existing = nextDocuments.find((document) =>
        document.productId === productId &&
        document.contentSha256 === contentSha256
      )
      if (existing) {
        const canRestore =
          !nextFiles.has(existing.clientUploadId) &&
          existing.fileName === file.name &&
          existing.fileSizeBytes === file.size &&
          existing.contentType === contentType
        if (canRestore) {
          nextFiles.set(existing.clientUploadId, { file, contentSha256 })
        } else {
          errors.push(`${file.name}: This document is already selected for this service.`)
        }
        continue
      }

      const duplicate = duplicateDocuments.find((document) =>
        document.contentSha256 === contentSha256
      )
      if (duplicate) {
        errors.push(`${file.name}: This document is already selected in your cart.`)
        continue
      }

      const replacedIndex = nextDocuments.findIndex((document) =>
        document.productId === productId &&
        !nextFiles.has(document.clientUploadId) &&
        document.fileName === file.name &&
        document.fileSizeBytes === file.size &&
        document.contentType === contentType
      )
      const document = {
        clientUploadId: crypto.randomUUID(),
        productId,
        fileName: file.name,
        fileSizeBytes: file.size,
        contentType,
        contentSha256
      }
      if (replacedIndex >= 0) {
        nextFiles.delete(nextDocuments[replacedIndex].clientUploadId)
        nextDocuments.splice(replacedIndex, 1, document)
      } else {
        nextDocuments.push(document)
      }
      nextFiles.set(document.clientUploadId, { file, contentSha256 })
    }

    onDocumentsChange(nextDocuments, nextFiles)
    setDocumentError(errors.join(' '))
    setIsValidating(false)
  }

  function removeDocument(documentId) {
    const nextFiles = new Map(availableFiles)
    nextFiles.delete(documentId)
    onDocumentsChange(
      documents.filter((document) => document.clientUploadId !== documentId),
      nextFiles
    )
    setDocumentError('')
  }

  return (
    <section className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-5 sm:p-6">
      <div>
        <h2 className="text-base font-bold">
          Additional Information / Customer Requirements
          <span className="ml-1 text-xs font-normal text-[var(--muted)]">(Optional)</span>
        </h2>
        <p className="mt-1 text-xs leading-5 text-[var(--muted)]">
          Help us tailor {serviceName} to you. You can leave this blank.
        </p>
      </div>

      <label className="mt-4 block text-sm font-medium">
        Additional information
        <textarea
          value={customerRequirements || ''}
          maxLength={5000}
          onChange={(event) => onRequirementsChange(event.target.value)}
          onBlur={onRequirementsBlur}
          placeholder={servicePrompts[productId] || 'Share information that will help us fulfill this service.'}
          className="mt-2 min-h-28 w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3 py-3 text-sm text-[var(--foreground)] outline-none transition focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
        />
      </label>
      <p className="mt-1 text-right text-xs text-[var(--muted)]">
        {(customerRequirements || '').length}/5000 characters
      </p>

      <div className="mt-5 border-t border-[var(--border)] pt-5">
        <h3 className="text-sm font-semibold">
          Upload Supporting Documents
          <span className="ml-1 text-xs font-normal text-[var(--muted)]">(Optional)</span>
        </h3>
        <p className="mt-1 text-xs leading-5 text-[var(--muted)]">
          Choose up to five documents across your cart, no larger than 10 MB each.
        </p>

        <label className="mt-4 flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-blue-500/50 bg-blue-500/[0.04] px-4 py-3 text-sm font-semibold text-blue-600 transition hover:bg-blue-500/10 dark:text-blue-300">
          <Upload size={17} aria-hidden="true" />
          {isValidating ? 'Checking documents…' : 'Choose documents'}
          <input
            type="file"
            className="sr-only"
            accept=".pdf,.doc,.docx,.jpg,.jpeg,.png,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,image/jpeg,image/png"
            multiple
            disabled={isValidating || remainingSlots === 0}
            onChange={handleFileSelection}
          />
        </label>
        <p className="mt-2 text-xs text-[var(--muted)]">
          PDF, DOC, DOCX, JPG, JPEG, or PNG · {selectedCount}/5 selected for this order
        </p>

        {documents.length > 0 && (
          <ul className="mt-4 space-y-2">
            {documents.map((document) => {
              const fileRecord = availableFiles.get(document.clientUploadId)
              return (
                <li
                  key={document.clientUploadId}
                  className="flex items-start gap-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3"
                >
                  <FileText size={18} className="mt-0.5 shrink-0 text-blue-500" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="break-all text-sm font-medium">{document.fileName}</p>
                    <p className="mt-1 text-xs text-[var(--muted)]">
                      {formatStoreCustomerDocumentSize(document.fileSizeBytes)}
                      {!fileRecord && (
                        <span className="block text-amber-700 dark:text-amber-300">
                          File not restored after refresh. Select it again or remove it.
                        </span>
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${document.fileName}`}
                    onClick={() => removeDocument(document.clientUploadId)}
                    className="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-[var(--muted)] transition hover:bg-red-500/10 hover:text-red-600"
                  >
                    <Trash2 size={17} aria-hidden="true" />
                  </button>
                </li>
              )
            })}
          </ul>
        )}

        {documentError && (
          <p role="alert" className="mt-3 rounded-xl bg-red-500/10 p-3 text-sm text-red-600 dark:text-red-300">
            {documentError}
          </p>
        )}
      </div>

      <p className="mt-5 rounded-xl border border-blue-500/20 bg-blue-500/[0.06] p-4 text-xs leading-5 text-[var(--muted)]">
        <strong className="text-[var(--foreground)]">Privacy notice:</strong>{' '}
        Requirements and documents are private and used only to fulfill your
        order. Do not include passwords, one-time codes, or account credentials.
        Files stay in this browser until secure checkout.
      </p>
    </section>
  )
}
