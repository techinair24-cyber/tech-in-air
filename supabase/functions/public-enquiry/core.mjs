export class RequestError extends Error {
  constructor(message, status = 400) {
    super(message)
    this.status = status
  }
}

export function validateEnquiry(body) {
  const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : ''
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  const phone = typeof body.phone === 'string' ? body.phone.trim() : ''
  const organization = typeof body.organization === 'string' ? body.organization.trim() : ''
  const serviceRequested = typeof body.serviceRequested === 'string' ? body.serviceRequested.trim() : ''
  const requirements = typeof body.requirements === 'string' ? body.requirements.trim() : ''
  const source = body.source === undefined ? 'website' : body.source
  const estimatedBudgetMinor = body.estimatedBudgetMinor === null || body.estimatedBudgetMinor === undefined
    ? null
    : body.estimatedBudgetMinor

  if (!customerName || customerName.length > 120) throw new RequestError('Enter a customer name of no more than 120 characters.')
  if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    throw new RequestError('Enter a valid email address.')
  }
  if (phone.length < 5 || phone.length > 40) throw new RequestError('Enter a valid phone number.')
  if (organization.length > 200) throw new RequestError('Organization name is too long.')
  if (!serviceRequested || serviceRequested.length > 160) throw new RequestError('Select or enter a requested service.')
  if (requirements.length > 5000) throw new RequestError('Requirements must be 5000 characters or fewer.')
  if (estimatedBudgetMinor !== null && (!Number.isSafeInteger(estimatedBudgetMinor) || estimatedBudgetMinor < 0)) {
    throw new RequestError('Estimated budget is invalid.')
  }
  if (source !== 'website' && source !== 'quotation') throw new RequestError('Enquiry source is invalid.')

  return {
    customerName,
    email,
    phone,
    organization,
    serviceRequested,
    requirements,
    estimatedBudgetMinor,
    source,
  }
}
