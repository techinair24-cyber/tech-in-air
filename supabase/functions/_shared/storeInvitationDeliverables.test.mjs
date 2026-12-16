import assert from 'node:assert/strict'
import test from 'node:test'
import { storeInvitationDeliverablesHandler } from './storeInvitationDeliverables.mjs'
import { sha256Hex } from './storeCheckoutCore.mjs'

const orderNumber = `TIA-${'A'.repeat(32)}`
const customerId = '00000000-0000-4000-8000-000000000001'
const orderId = '00000000-0000-4000-8000-000000000002'
const itemId = '00000000-0000-4000-8000-000000000003'
const accessToken = 'A'.repeat(43)

function createService({
  order = {
    id: orderId,
    order_status: 'delivered',
    payment_status: 'free',
    total_paise: '0',
    customer_access_token_hash: null
  },
  ownerId = customerId,
  deliverables = [{
    order_id: orderId,
    order_item_id: itemId,
    product_id: 'invitation-wedding-invitation',
    file_name: 'wedding.png',
    content_type: 'image/png',
    file_size_bytes: '2048',
    object_path: `${orderId}/${itemId}/file.png`,
    upload_status: 'verified',
    is_current: true
  }]
} = {}) {
  const rateLimits = []
  const tables = {
    store_orders: [{ order_number: orderNumber, ...order }],
    store_customer_ownership: ownerId ? [{ order_id: orderId, customer_id: ownerId }] : [],
    store_order_items: [{
      id: itemId,
      order_id: orderId,
      product_id: 'invitation-wedding-invitation',
      product_name: 'Wedding Invitation',
      category_id: 'invitations',
      configuration: { eventTitle: 'Mira and Arjun' }
    }],
    store_invitation_deliverables: deliverables
  }
  const service = {
    rpc: async (name, args) => {
      if (name === 'consume_store_checkout_rate_limit') {
        rateLimits.push(args)
        return { data: true, error: null }
      }
      return { data: null, error: new Error(`Unexpected RPC: ${name}`) }
    },
    from(table) {
      const filters = []
      const query = {
        select() { return this },
        eq(column, value) { filters.push([column, value]); return this },
        maybeSingle() {
          const row = (tables[table] || []).find((candidate) =>
            filters.every(([key, value]) => candidate[key] === value)
          ) || null
          return Promise.resolve({ data: row, error: null })
        },
        then(resolve, reject) {
          const rows = (tables[table] || []).filter((candidate) =>
            filters.every(([key, value]) => candidate[key] === value)
          )
          return Promise.resolve({ data: rows, error: null }).then(resolve, reject)
        }
      }
      return query
    },
    storage: {
      from(bucket) {
        assert.equal(bucket, 'store-invitation-deliverables')
        return {
          createSignedUrl: async (path, seconds, options) => ({
            data: {
              signedUrl: `https://local.invalid/${encodeURIComponent(path)}?ttl=${seconds}&download=${Boolean(options?.download)}`
            },
            error: null
          })
        }
      }
    }
  }
  return { service, rateLimits }
}

function request(token = '') {
  return new Request('http://localhost/functions/v1/store-invitation-deliverables', {
    method: 'POST',
    headers: token ? { 'x-store-order-token': token, 'x-forwarded-for': '192.0.2.1' } : { 'x-forwarded-for': '192.0.2.1' }
  })
}

test('registered customers can retrieve delivered zero-value invitation files securely', async () => {
  const { service, rateLimits } = createService()
  const result = await storeInvitationDeliverablesHandler({
    request: request(),
    body: { action: 'list', orderNumber },
    service,
    authenticatedUser: { id: customerId }
  })
  assert.equal(result.files.length, 1)
  assert.equal(result.files[0].eventTitle, 'Mira and Arjun')
  assert.match(result.files[0].previewUrl, /ttl=900/)
  assert.match(result.files[0].downloadUrl, /download=true/)
  assert.equal(rateLimits.length, 1)
  for (const privateField of ['order_id', 'customer_id', 'object_path', 'accessToken']) {
    assert.equal(privateField in result.files[0], false)
  }
})

test('guest access requires the matching order token and includes no order metadata', async () => {
  const tokenHash = await sha256Hex(accessToken)
  const { service } = createService({
    ownerId: null,
    order: {
      id: orderId,
      order_status: 'delivered',
      payment_status: 'paid',
      total_paise: '9900',
      customer_access_token_hash: tokenHash
    }
  })
  const result = await storeInvitationDeliverablesHandler({
    request: request(accessToken),
    body: { action: 'list', orderNumber },
    service,
    authenticatedUser: null
  })
  assert.equal(result.files.length, 1)
  assert.equal('object_path' in result.files[0], false)
  await assert.rejects(
    storeInvitationDeliverablesHandler({
      request: request(),
      body: { action: 'list', orderNumber },
      service,
      authenticatedUser: null
    }),
    (error) => error.status === 404
  )
})

test('an unrelated signed-in user cannot use another customer order number', async () => {
  const { service } = createService({ ownerId: '00000000-0000-4000-8000-000000000099' })
  await assert.rejects(
    storeInvitationDeliverablesHandler({
      request: request(),
      body: { action: 'list', orderNumber },
      service,
      authenticatedUser: { id: customerId }
    }),
    (error) => error.status === 404
  )
})

test('only delivered paid or zero-value orders return files', async () => {
  const { service } = createService({
    order: {
      id: orderId,
      order_status: 'ready_for_delivery',
      payment_status: 'free',
      total_paise: '0'
    }
  })
  const result = await storeInvitationDeliverablesHandler({
    request: request(),
    body: { action: 'list', orderNumber },
    service,
    authenticatedUser: { id: customerId }
  })
  assert.deepEqual(result, { files: [] })
})
