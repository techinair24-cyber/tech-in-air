import { invokeStoreFunction } from './storeCheckoutApi'

export async function loadStoreInvitationDeliverables(orderNumber, guestAccessToken = '') {
  const headers = guestAccessToken
    ? { 'X-Store-Order-Token': guestAccessToken }
    : {}
  const { data, error } = await invokeStoreFunction('store-invitation-deliverables', {
    body: { action: 'list', orderNumber },
    headers
  })
  if (error || !data || !Array.isArray(data.files)) {
    throw new Error('Delivered invitation files could not be loaded securely. Refresh the order and try again.')
  }
  const valid = data.files.every((file) =>
    file && typeof file.productId === 'string'
    && typeof file.productName === 'string'
    && typeof file.fileName === 'string'
    && ['image/jpeg', 'image/png', 'application/pdf', 'video/mp4'].includes(file.contentType)
    && Number.isSafeInteger(file.fileSizeBytes)
    && typeof file.previewUrl === 'string'
    && typeof file.downloadUrl === 'string'
    && file.expiresInSeconds === 15 * 60
  )
  if (!valid) throw new Error('Delivered invitation file details were invalid.')
  return data.files
}
