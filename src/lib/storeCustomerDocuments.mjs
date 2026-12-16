export const MAX_STORE_CUSTOMER_DOCUMENT_BYTES = 10 * 1024 * 1024
export const MAX_STORE_CUSTOMER_DOCUMENTS = 5

const mimeTypesByExtension = {
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp'
}

export function getStoreCustomerDocumentMimeType(fileName) {
  const extension = typeof fileName === 'string'
    ? fileName.match(/\.([^.]+)$/)?.[1]?.toLowerCase()
    : null
  return extension ? mimeTypesByExtension[extension] || null : null
}

export function getStoreCustomerDocumentError(file, selectedCount) {
  if (!file || typeof file.name !== 'string') {
    return 'Choose a supported file.'
  }
  if (!getStoreCustomerDocumentMimeType(file.name)) {
    return 'Use a PDF, DOC, DOCX, JPG, JPEG, PNG, or WebP file.'
  }
  if (!Number.isSafeInteger(file.size) || file.size < 1) {
    return 'The selected file is empty or invalid.'
  }
  if (file.size > MAX_STORE_CUSTOMER_DOCUMENT_BYTES) {
    return 'Each file must be no larger than 10 MB.'
  }
  if (selectedCount >= MAX_STORE_CUSTOMER_DOCUMENTS) {
    return 'You can select up to five supporting documents.'
  }
  return ''
}

export function formatStoreCustomerDocumentSize(size) {
  if (size < 1024 * 1024) return `${Math.max(1, Math.ceil(size / 1024))} KB`
  return `${(size / (1024 * 1024)).toFixed(2)} MB`
}

export async function hashStoreCustomerDocument(file) {
  const digest = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, '0')
  ).join('')
}
