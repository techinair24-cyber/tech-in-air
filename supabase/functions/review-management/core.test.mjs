import assert from 'node:assert/strict'
import test from 'node:test'
import {
  getNextReviewStatus,
  isReviewStatus,
  listAdminReviews,
  normalizePhotoSelection,
  normalizeReviewInput,
  RequestError,
  verifyAdminRequest,
} from './core.mjs'

function createRequest(authorization) {
  return new Request('https://example.test/functions/v1/review-management', {
    method: 'POST',
    headers: authorization ? { authorization } : {},
  })
}

function createAuthClient({ user = null, error = null } = {}) {
  return () => ({
    auth: {
      getUser: async () => ({ data: { user }, error }),
    },
  })
}

function createReviewService(rows, error = null) {
  const calls = []
  return {
    calls,
    from(table) {
      assert.equal(table, 'reviews')
      return {
        select(columns, options = {}) {
          const query = {
            columns,
            options,
            filters: [],
            orders: [],
            from: 0,
            to: Infinity,
            order(column, orderOptions) {
              this.orders.push({ column, ...orderOptions })
              return this
            },
            eq(column, value) {
              this.filters.push({ column, value })
              return this
            },
            range(from, to) {
              this.from = from
              this.to = to
              return this
            },
            then(resolve, reject) {
              calls.push({
                columns: this.columns,
                options: this.options,
                filters: this.filters,
                orders: this.orders,
                range: [this.from, this.to],
              })
              const filtered = rows.filter((row) =>
                this.filters.every(({ column, value }) => row[column] === value))
              const sorted = [...filtered].sort((first, second) => {
                for (const { column, ascending } of this.orders) {
                  const left = first[column]
                  const right = second[column]
                  const comparison = typeof left === 'number' && typeof right === 'number'
                    ? left - right
                    : String(left).localeCompare(String(right))
                  if (comparison !== 0) return ascending ? comparison : -comparison
                }
                return 0
              })
              const selectedColumns = this.columns.split(',').map((column) => column.trim())
              const data = this.options.head
                ? null
                : sorted.slice(this.from, this.to + 1).map((row) =>
                  Object.fromEntries(selectedColumns.map((column) => [column, row[column]])))
              return Promise.resolve({ data, count: filtered.length, error }).then(resolve, reject)
            },
          }
          return query
        },
      }
    },
  }
}

const sampleReviews = [
  {
    id: '1',
    customer_name: 'Asha',
    college_name: 'College A',
    education: 'Engineering',
    project_type: 'Project A',
    rating: 5,
    review_text: 'Excellent work from the team.',
    photo_paths: ['1/photo.jpg'],
    status: 'approved',
    created_at: '2026-11-20T10:00:00Z',
    updated_at: 'not-an-allowed-field',
    edit_token: 'not-an-allowed-field',
  },
  {
    id: '2',
    customer_name: 'Bala',
    college_name: 'College B',
    education: 'Diploma',
    project_type: 'Project B',
    rating: 4,
    review_text: 'The result was very good.',
    photo_paths: [],
    status: 'pending',
    created_at: '2026-11-22T10:00:00Z',
  },
  {
    id: '3',
    customer_name: 'Chitra',
    college_name: 'College C',
    education: 'Engineering',
    project_type: 'Project C',
    rating: 3,
    review_text: 'A useful project experience.',
    photo_paths: [],
    status: 'rejected',
    created_at: '2026-11-21T10:00:00Z',
  },
  {
    id: '4',
    customer_name: 'Deepa',
    college_name: 'College D',
    education: 'Diploma',
    project_type: 'Project D',
    rating: 5,
    review_text: 'Everything was completed on time.',
    photo_paths: [],
    status: 'approved',
    created_at: '2026-11-19T10:00:00Z',
  },
  {
    id: '5',
    customer_name: 'Esha',
    college_name: 'College E',
    education: 'Engineering',
    project_type: 'Project E',
    rating: 4,
    review_text: 'Very helpful and professional.',
    photo_paths: [],
    status: 'pending',
    created_at: '2026-11-18T10:00:00Z',
  },
]

test('authorized administrators can list reviews with only the verified admin role', async () => {
  const request = createRequest('Bearer verified-admin-token')
  let clientConfiguration
  await verifyAdminRequest(request, {
    supabaseUrl: 'https://project.example',
    anonKey: 'public-anon-key',
    createClient: (url, key, options) => {
      clientConfiguration = { url, key, options }
      return createAuthClient({
        user: { app_metadata: { role: 'admin' }, user_metadata: { role: 'user' } },
      })()
    },
  })
  assert.deepEqual(clientConfiguration, {
    url: 'https://project.example',
    key: 'public-anon-key',
    options: {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { headers: { Authorization: 'Bearer verified-admin-token' } },
    },
  })

  const service = createReviewService(sampleReviews)
  const result = await listAdminReviews(service, {})
  assert.equal(result.pagination.total, 5)
  assert.equal(result.reviews.length, 5)
})

test('rejects missing administrator authentication', async () => {
  let clientCreated = false
  await assert.rejects(
    verifyAdminRequest(createRequest(), {
      supabaseUrl: 'https://project.example',
      anonKey: 'public-anon-key',
      createClient: () => { clientCreated = true },
    }),
    (error) => error instanceof RequestError && error.status === 401,
  )
  assert.equal(clientCreated, false)
})

test('rejects invalid bearer tokens', async () => {
  await assert.rejects(
    verifyAdminRequest(createRequest('Bearer invalid-token'), {
      supabaseUrl: 'https://project.example',
      anonKey: 'public-anon-key',
      createClient: createAuthClient({ error: new Error('invalid token') }),
    }),
    (error) => error instanceof RequestError && error.status === 403,
  )
})

test('rejects users without app_metadata.role admin', async () => {
  await assert.rejects(
    verifyAdminRequest(createRequest('Bearer valid-user-token'), {
      supabaseUrl: 'https://project.example',
      anonKey: 'public-anon-key',
      createClient: createAuthClient({
        user: { app_metadata: { role: 'member' }, user_metadata: { role: 'admin' } },
      }),
    }),
    (error) => error instanceof RequestError && error.status === 403,
  )
})

test('returns an empty page with exact zero counts', async () => {
  const result = await listAdminReviews(createReviewService([]), {})
  assert.deepEqual(result, {
    reviews: [],
    pagination: { page: 1, pageSize: 25, total: 0, totalPages: 0 },
    counts: { total: 0, pending: 0, approved: 0, rejected: 0 },
  })
})

test('paginates in stable order and counts every status across all pages', async () => {
  const service = createReviewService(sampleReviews)
  const result = await listAdminReviews(service, { page: 2, pageSize: 2 })
  assert.deepEqual(result.reviews.map(({ id }) => id), ['1', '4'])
  assert.deepEqual(result.pagination, { page: 2, pageSize: 2, total: 5, totalPages: 3 })
  assert.deepEqual(result.counts, { total: 5, pending: 2, approved: 2, rejected: 1 })
  assert.deepEqual(service.calls[0].orders, [
    { column: 'created_at', ascending: false },
    { column: 'id', ascending: false },
  ])
  assert.deepEqual(Object.keys(result.reviews[0]), [
    'id',
    'customer_name',
    'customer_type',
    'college_name',
    'education',
    'project_type',
    'company_name',
    'service_name',
    'rating',
    'review_text',
    'photo_paths',
    'status',
    'created_at',
    'review_type',
    'store_order_id',
    'store_product_id',
    'store_product_name',
    'verified_purchase',
  ])
  assert.equal(service.calls.length, 4)
})

test('rejects out-of-range pagination instead of issuing an unbounded query', async () => {
  await assert.rejects(
    listAdminReviews(createReviewService(sampleReviews), { page: 0, pageSize: 25 }),
    (error) => error instanceof RequestError && error.status === 400,
  )
  await assert.rejects(
    listAdminReviews(createReviewService(sampleReviews), { page: 1, pageSize: 101 }),
    (error) => error instanceof RequestError && error.status === 400,
  )
})

test('propagates database errors for the existing API error handler', async () => {
  const databaseError = new Error('database unavailable')
  await assert.rejects(
    listAdminReviews(createReviewService(sampleReviews, databaseError), {}),
    (error) => error === databaseError,
  )
})

test('preserves existing review status, validation, and photo-selection rules', () => {
  assert.deepEqual(['pending', 'approved', 'rejected'].filter(isReviewStatus), [
    'pending',
    'approved',
    'rejected',
  ])
  assert.equal(isReviewStatus('hidden'), false)
  assert.equal(getNextReviewStatus('approved', true), 'pending')
  assert.equal(getNextReviewStatus('approved', false), 'approved')
  assert.equal(normalizeReviewInput({
    customerName: ' Asha ',
    collegeName: ' College A ',
    education: 'Engineering',
    projectName: ' Project A ',
    rating: 5,
    reviewText: ' A valid review text. ',
  }).customerName, 'Asha')
  assert.deepEqual(normalizePhotoSelection(
    '1',
    ['1/old.jpg'],
    ['1/old.jpg'],
    ['1/new.png'],
  ).nextPaths, ['1/old.jpg', '1/new.png'])
})

