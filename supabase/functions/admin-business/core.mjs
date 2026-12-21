export class RequestError extends Error {
  constructor(message, status = 400, code = 'VALIDATION_ERROR') {
    super(message)
    this.status = status
    this.code = code
  }
}

export const allowedSectionTypes = new Set([
  'hero', 'text', 'image-text', 'feature-grid', 'service-cards', 'project-cards',
  'pricing-table', 'faq', 'statistics', 'testimonials', 'gallery', 'cta',
  'contact', 'featured-projects', 'capabilities', 'solutions', 'technology-list', 'reviews',
])

export function isVerifiedAdmin(user) {
  return user?.app_metadata?.role === 'admin'
}

export function objectValue(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new RequestError('A JSON object is required.')
  }
  return value
}

export function parsePage(value, fallback, max, label) {
  if (value === undefined) return fallback
  if (!Number.isSafeInteger(value) || Number(value) < 1 || Number(value) > max) {
    throw new RequestError(`${label} is outside the supported range.`)
  }
  return Number(value)
}

export function validateSearch(value) {
  if (value === undefined || value === '') return ''
  if (typeof value !== 'string' || value.length > 100 || !/^[\p{L}\p{N}\s@.'+-]+$/u.test(value.trim())) {
    throw new RequestError('Search contains unsupported characters.')
  }
  return value.trim()
}

export function validatePageContent(value) {
  const content = objectValue(value)
  const sections = content.sections
  if (sections !== undefined) {
    if (!Array.isArray(sections) || sections.length > 100) {
      throw new RequestError('Page content must contain no more than 100 structured sections.')
    }
    for (const sectionValue of sections) {
      const section = objectValue(sectionValue)
      if (typeof section.type !== 'string' || !allowedSectionTypes.has(section.type)) {
        throw new RequestError('Page content contains an unsupported section type.')
      }
    }
  }

  const inspect = (item, depth = 0) => {
    if (depth > 12) throw new RequestError('Page content is nested too deeply.')
    if (Array.isArray(item)) {
      item.forEach((child) => inspect(child, depth + 1))
      return
    }
    if (!item || typeof item !== 'object') {
      if (typeof item === 'string' && /<\s*script\b|javascript\s*:/i.test(item)) {
        throw new RequestError('Executable markup is not allowed in page content.')
      }
      return
    }
    for (const [key, child] of Object.entries(item)) {
      if (/^(html|script|on[a-z]+)$/i.test(key)) {
        throw new RequestError('Executable markup is not allowed in page content.')
      }
      inspect(child, depth + 1)
    }
  }
  inspect(content)
  return content
}

export function validateMediaFields(fields) {
  const bucket = fields.bucket
  const allowedTypes = bucket === 'site-media'
    ? ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
    : ['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
  const maximumSize = bucket === 'site-media' ? 10 * 1024 * 1024 : 20 * 1024 * 1024
  if (bucket !== 'site-media' && bucket !== 'business-files') {
    throw new RequestError('The selected media bucket is not supported.')
  }
  if (typeof fields.object_path !== 'string' || fields.object_path.length > 1024
    || !fields.object_path || fields.object_path.startsWith('/')
    || fields.object_path.includes('..') || fields.object_path.includes('\\')) {
    throw new RequestError('The media object path is invalid.')
  }
  if (typeof fields.original_filename !== 'string' || fields.original_filename.length < 1 || fields.original_filename.length > 255) {
    throw new RequestError('The media filename is invalid.')
  }
  if (typeof fields.mime_type !== 'string' || !allowedTypes.includes(fields.mime_type)) {
    throw new RequestError('The media file type is not supported for this bucket.')
  }
  if (!Number.isSafeInteger(fields.size_bytes) || fields.size_bytes < 1 || fields.size_bytes > maximumSize) {
    throw new RequestError('The media file size is outside the supported limit.')
  }
  if (fields.bucket === 'site-media' && fields.is_public !== true) {
    throw new RequestError('Site media must be marked public.')
  }
  if (fields.bucket === 'business-files' && fields.is_public !== false) {
    throw new RequestError('Business files must remain private.')
  }
  if (fields.alt_text !== undefined && (typeof fields.alt_text !== 'string' || fields.alt_text.length > 500)) {
    throw new RequestError('The media alternative text is invalid.')
  }
  if (fields.folder !== undefined && (typeof fields.folder !== 'string' || fields.folder.length < 1 || fields.folder.length > 120)) {
    throw new RequestError('The media folder is invalid.')
  }
  return fields
}

export function pickFields(value, permitted) {
  const fields = objectValue(value)
  const unknownFields = Object.keys(fields).filter((key) => !permitted.includes(key))
  if (unknownFields.length) throw new RequestError(`Unsupported field: ${unknownFields[0]}.`)
  if (!Object.keys(fields).length) throw new RequestError('At least one field is required.')
  return fields
}

export function validateFilterValue(field, value, rules) {
  const rule = rules[field]
  if (rule === undefined) throw new RequestError(`Filtering by ${field} is not supported.`)
  if (Array.isArray(rule)) {
    if (typeof value !== 'string' || !rule.includes(value)) {
      throw new RequestError(`Invalid ${field} filter.`)
    }
  } else if (rule === 'boolean') {
    if (typeof value !== 'boolean') throw new RequestError(`Invalid ${field} filter.`)
  } else if (rule === 'uuid') {
    if (typeof value !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)) {
      throw new RequestError(`Invalid ${field} filter.`)
    }
  } else if (rule === 'text') {
    if (typeof value !== 'string' || value.length > 120) throw new RequestError(`Invalid ${field} filter.`)
  } else {
    throw new RequestError(`Filtering by ${field} is not supported.`)
  }
}

export function computeLineItem(fields) {
  const quantityText = String(fields.quantity ?? '')
  if (!/^\d{1,8}(?:\.\d{1,2})?$/.test(quantityText) || Number(quantityText) <= 0) {
    throw new RequestError('Quantity must be a positive number with up to two decimal places.')
  }
  const quantity = Number(quantityText)
  const unitPrice = fields.unit_price_minor
  const discount = fields.discount_minor ?? 0
  const taxRate = fields.tax_basis_points ?? 0
  if (
    !Number.isSafeInteger(unitPrice) || Number(unitPrice) < 0
    || !Number.isSafeInteger(discount) || Number(discount) < 0
    || !Number.isSafeInteger(taxRate) || Number(taxRate) < 0 || Number(taxRate) > 10000
  ) {
    throw new RequestError('Line item prices and tax rates are invalid.')
  }
  const quantityHundredths = BigInt(Math.round(quantity * 100))
  const subtotal = Number((BigInt(unitPrice) * quantityHundredths + 50n) / 100n)
  if (!Number.isSafeInteger(subtotal) || discount > subtotal) {
    throw new RequestError('The line item discount exceeds its subtotal.')
  }
  const taxable = subtotal - discount
  const tax = Number((BigInt(taxable) * BigInt(taxRate) + 5000n) / 10000n)
  const total = taxable + tax
  if (!Number.isSafeInteger(tax) || !Number.isSafeInteger(total)) {
    throw new RequestError('The calculated line item total is too large.')
  }
  return {
    ...fields,
    quantity,
    unit_price_minor: Number(unitPrice),
    discount_minor: Number(discount),
    tax_basis_points: Number(taxRate),
    subtotal_minor: subtotal,
    tax_minor: tax,
    total_minor: total,
  }
}

export function databaseRequestError(error, message, status = 500) {
  const databaseCode = error?.code
  if (['42P01', '42703', '42883', 'PGRST202', 'PGRST204', 'PGRST205'].includes(databaseCode)) {
    return new RequestError(
      'The centralized admin database migration is required or incomplete. Apply the approved centralized migrations before retrying.',
      503,
      'MIGRATION_REQUIRED',
    )
  }
  if (databaseCode === '42501') {
    return new RequestError('Database permission denied. Verify the administrator policies and function authorization.', 403, 'PERMISSION_DENIED')
  }
  return new RequestError(message, status, 'DATABASE_ERROR')
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export function validateUnallocatedPaymentLink(body) {
  const paymentId = body.paymentId
  const invoiceId = body.invoiceId ?? null
  const projectId = body.projectId ?? null
  if (typeof paymentId !== 'string' || !uuidPattern.test(paymentId)) {
    throw new RequestError('A valid payment is required.')
  }
  if ((invoiceId === null) === (projectId === null)) {
    throw new RequestError('Select exactly one invoice or project.')
  }
  if (invoiceId !== null && (typeof invoiceId !== 'string' || !uuidPattern.test(invoiceId))) {
    throw new RequestError('A valid invoice is required.')
  }
  if (projectId !== null && (typeof projectId !== 'string' || !uuidPattern.test(projectId))) {
    throw new RequestError('A valid project is required.')
  }
  return { paymentId, invoiceId, projectId }
}

export function validatePaymentRequestId(body) {
  const requestId = body?.requestId
  if (typeof requestId !== 'string' || !uuidPattern.test(requestId)) {
    throw new RequestError('A valid payment request ID is required.')
  }
  return requestId
}
