import { createClient } from 'npm:@supabase/supabase-js@2'
import { getCorsHeaders, isCorsOriginAllowed, parseCorsAllowedOrigins } from '../_shared/cors.mjs'
import {
  RequestError,
  computeLineItem,
  databaseRequestError,
  isVerifiedAdmin,
  objectValue,
  parsePage,
  pickFields,
  validateFilterValue,
  validateMediaFields,
  validatePageContent,
  validatePaymentRequestId,
  validateSearch,
  validateUnallocatedPaymentLink,
} from './core.mjs'

const allowedOrigins = parseCorsAllowedOrigins(Deno.env.get('ADMIN_ALLOWED_ORIGINS'))

type RequestBody = Record<string, unknown> & { action?: unknown }

const entities = {
  sitePages: {
    table: 'site_pages',
    idField: 'id',
    searchFields: ['slug', 'title'],
    sortable: ['updated_at', 'created_at', 'title', 'slug'],
    filters: { status: ['draft', 'published', 'archived'] },
    createFields: ['slug', 'title', 'draft_content', 'draft_seo'],
    updateFields: ['slug', 'title', 'draft_content', 'draft_seo'],
    archiveField: 'status',
    archiveValue: 'archived',
  },
  pageVersions: {
    table: 'site_page_versions',
    idField: 'id',
    searchFields: [],
    sortable: ['created_at', 'version'],
    filters: { page_id: 'uuid', status: ['draft', 'published', 'archived'] },
    createFields: [],
    updateFields: [],
  },
  media: {
    table: 'media_assets',
    idField: 'id',
    searchFields: ['original_filename', 'alt_text', 'folder'],
    sortable: ['created_at', 'original_filename', 'size_bytes'],
    filters: { bucket: ['site-media', 'business-files'], is_public: 'boolean' },
    createFields: ['bucket', 'object_path', 'original_filename', 'mime_type', 'size_bytes', 'alt_text', 'folder', 'is_public'],
    updateFields: ['alt_text', 'folder', 'is_public'],
    archiveField: null,
  },
  serviceCategories: {
    table: 'service_categories',
    idField: 'id',
    searchFields: ['name', 'slug'],
    sortable: ['sort_order', 'name', 'created_at'],
    filters: { status: ['draft', 'published', 'archived'] },
    createFields: ['slug', 'name', 'description', 'status', 'sort_order'],
    updateFields: ['slug', 'name', 'description', 'status', 'sort_order'],
    archiveField: 'status',
    archiveValue: 'archived',
  },
  services: {
    table: 'services',
    idField: 'id',
    searchFields: ['name', 'slug', 'short_description'],
    sortable: ['sort_order', 'name', 'created_at', 'updated_at'],
    filters: { status: ['draft', 'published', 'archived'], enabled: 'boolean', category_id: 'uuid' },
    createFields: ['category_id', 'slug', 'name', 'short_description', 'description', 'image_path', 'features', 'faqs', 'details', 'status', 'enabled', 'featured', 'sort_order'],
    updateFields: ['category_id', 'slug', 'name', 'short_description', 'description', 'image_path', 'features', 'faqs', 'details', 'status', 'enabled', 'featured', 'sort_order'],
    archiveField: 'status',
    archiveValue: 'archived',
  },
  packages: {
    table: 'service_packages',
    idField: 'id',
    searchFields: ['name', 'slug', 'description'],
    sortable: ['sort_order', 'name', 'price_minor', 'created_at'],
    filters: { status: ['draft', 'published', 'archived'], available: 'boolean', service_id: 'uuid' },
    createFields: ['service_id', 'slug', 'name', 'description', 'pricing_type', 'price_minor', 'currency', 'billing_interval', 'features', 'limitations', 'status', 'available', 'recommended', 'sort_order'],
    updateFields: ['slug', 'name', 'description', 'pricing_type', 'price_minor', 'currency', 'billing_interval', 'features', 'limitations', 'status', 'available', 'recommended', 'sort_order'],
    archiveField: 'status',
    archiveValue: 'archived',
  },
  offers: {
    table: 'offers',
    idField: 'id',
    searchFields: ['title', 'description'],
    sortable: ['starts_at', 'ends_at', 'created_at'],
    filters: { status: ['draft', 'scheduled', 'active', 'inactive', 'expired'], service_id: 'uuid', package_id: 'uuid' },
    createFields: ['service_id', 'package_id', 'title', 'description', 'discount_type', 'discount_value', 'banner_content', 'terms', 'starts_at', 'ends_at', 'status'],
    updateFields: ['service_id', 'package_id', 'title', 'description', 'discount_type', 'discount_value', 'banner_content', 'terms', 'starts_at', 'ends_at', 'status'],
    archiveField: 'status',
    archiveValue: 'inactive',
  },
  announcements: {
    table: 'announcements',
    idField: 'id',
    searchFields: ['title', 'content'],
    sortable: ['priority', 'starts_at', 'ends_at', 'created_at'],
    filters: { status: ['draft', 'scheduled', 'published', 'inactive'], display_location: ['sitewide', 'home', 'services', 'contact'] },
    createFields: ['title', 'content', 'display_location', 'priority', 'starts_at', 'ends_at', 'status'],
    updateFields: ['title', 'content', 'display_location', 'priority', 'starts_at', 'ends_at', 'status'],
    archiveField: 'status',
    archiveValue: 'inactive',
  },
  enquiries: {
    table: 'enquiries',
    idField: 'id',
    searchFields: ['customer_name', 'email', 'phone', 'organization', 'service_requested'],
    sortable: ['created_at', 'updated_at', 'follow_up_at', 'status'],
    filters: { status: ['new', 'contacted', 'in_discussion', 'quotation_sent', 'converted', 'closed', 'rejected'], source: ['website', 'quotation', 'phone', 'whatsapp', 'manual', 'other'] },
    createFields: ['customer_name', 'email', 'phone', 'organization', 'service_requested', 'requirements', 'estimated_budget_minor', 'source', 'status', 'assigned_admin_id', 'follow_up_at'],
    updateFields: ['status', 'assigned_admin_id', 'follow_up_at'],
    archiveField: null,
  },
  enquiryNotes: {
    table: 'enquiry_notes',
    idField: 'id',
    searchFields: ['note'],
    sortable: ['created_at'],
    filters: { enquiry_id: 'uuid' },
    createFields: ['enquiry_id', 'note'],
    updateFields: [],
  },
  customers: {
    table: 'customers',
    idField: 'id',
    searchFields: ['display_name', 'email', 'phone', 'organization'],
    sortable: ['display_name', 'created_at', 'updated_at'],
    filters: { category: ['individual', 'education', 'business'] },
    createFields: ['display_name', 'email', 'phone', 'organization', 'category', 'internal_notes'],
    updateFields: ['display_name', 'email', 'phone', 'organization', 'category', 'internal_notes'],
    archiveField: 'archived_at',
    archiveValue: 'now',
  },
  projects: {
    table: 'customer_projects',
    idField: 'id',
    searchFields: ['project_number', 'name', 'category'],
    sortable: ['created_at', 'updated_at', 'expected_completion_date', 'status'],
    filters: { status: ['new', 'planning', 'in_progress', 'testing', 'awaiting_customer', 'completed', 'delivered', 'on_hold', 'cancelled'], customer_id: 'uuid' },
    createFields: ['customer_id', 'name', 'category', 'description', 'requirements', 'status', 'progress_percent', 'agreed_price_minor', 'advance_amount_minor', 'start_date', 'expected_completion_date', 'internal_notes', 'delivery_details'],
    updateFields: ['name', 'category', 'description', 'requirements', 'status', 'progress_percent', 'agreed_price_minor', 'advance_amount_minor', 'start_date', 'expected_completion_date', 'internal_notes', 'delivery_details'],
    archiveField: 'archived_at',
    archiveValue: 'now',
  },
  milestones: {
    table: 'project_milestones',
    idField: 'id',
    searchFields: ['title', 'description'],
    sortable: ['sort_order', 'due_date', 'created_at'],
    filters: { project_id: 'uuid' },
    createFields: ['project_id', 'title', 'description', 'due_date', 'completed_at', 'sort_order'],
    updateFields: ['title', 'description', 'due_date', 'completed_at', 'sort_order'],
  },
  tasks: {
    table: 'project_tasks',
    idField: 'id',
    searchFields: ['title', 'description'],
    sortable: ['sort_order', 'due_date', 'status', 'created_at'],
    filters: { project_id: 'uuid', status: ['todo', 'in_progress', 'blocked', 'done'] },
    createFields: ['project_id', 'milestone_id', 'title', 'description', 'status', 'due_date', 'assigned_admin_id', 'sort_order'],
    updateFields: ['milestone_id', 'title', 'description', 'status', 'due_date', 'assigned_admin_id', 'sort_order'],
  },
  portfolio: {
    table: 'portfolio_projects',
    idField: 'id',
    searchFields: ['title', 'slug', 'category', 'description'],
    sortable: ['sort_order', 'title', 'completed_at', 'created_at'],
    filters: { status: ['draft', 'published', 'archived'], featured: 'boolean' },
    createFields: ['slug', 'title', 'category', 'categories', 'description', 'technologies', 'image_paths', 'status', 'featured', 'sort_order', 'completed_at'],
    updateFields: ['slug', 'title', 'category', 'categories', 'description', 'technologies', 'image_paths', 'status', 'featured', 'sort_order', 'completed_at'],
    archiveField: 'status',
    archiveValue: 'archived',
  },
  quotations: {
    table: 'quotations',
    idField: 'id',
    searchFields: ['quotation_number', 'terms_snapshot', 'notes'],
    sortable: ['created_at', 'valid_until', 'status'],
    filters: { status: ['draft', 'sent', 'accepted', 'rejected', 'expired', 'cancelled'], customer_id: 'uuid' },
    createFields: ['customer_id', 'enquiry_id', 'currency', 'valid_until', 'terms_snapshot', 'notes'],
    updateFields: ['valid_until', 'terms_snapshot', 'notes'],
  },
  quotationItems: {
    table: 'quotation_items',
    idField: 'id',
    searchFields: ['description'],
    sortable: ['sort_order', 'description'],
    filters: { quotation_id: 'uuid' },
    createFields: ['quotation_id', 'description', 'quantity', 'unit_price_minor', 'discount_minor', 'tax_basis_points', 'sort_order'],
    updateFields: ['description', 'quantity', 'unit_price_minor', 'discount_minor', 'tax_basis_points', 'sort_order'],
  },
  invoices: {
    table: 'invoices',
    idField: 'id',
    searchFields: ['invoice_number', 'notes'],
    sortable: ['created_at', 'invoice_date', 'due_date', 'status'],
    filters: { status: ['draft', 'issued', 'partially_paid', 'paid', 'overdue', 'cancelled'], customer_id: 'uuid' },
    createFields: ['customer_id', 'project_id', 'currency', 'invoice_date', 'due_date', 'terms_snapshot', 'notes'],
    updateFields: ['invoice_date', 'due_date', 'terms_snapshot', 'notes'],
  },
  invoiceItems: {
    table: 'invoice_items',
    idField: 'id',
    searchFields: ['description'],
    sortable: ['sort_order', 'description'],
    filters: { invoice_id: 'uuid' },
    createFields: ['invoice_id', 'description', 'quantity', 'unit_price_minor', 'discount_minor', 'tax_basis_points', 'sort_order'],
    updateFields: ['description', 'quantity', 'unit_price_minor', 'discount_minor', 'tax_basis_points', 'sort_order'],
  },
  payments: {
    table: 'payments',
    idField: 'id',
    searchFields: ['receipt_number', 'transaction_reference', 'notes'],
    sortable: ['paid_at', 'created_at', 'amount_minor'],
    filters: { payment_method: ['upi', 'bank_transfer', 'cash', 'other'], invoice_id: 'uuid', project_id: 'uuid', customer_id: 'uuid' },
    createFields: [],
    updateFields: [],
  },
  expenses: {
    table: 'expenses',
    idField: 'id',
    searchFields: ['category', 'description', 'notes'],
    sortable: ['expense_date', 'amount_minor', 'created_at'],
    filters: { category: 'text' },
    createFields: ['category', 'description', 'amount_minor', 'currency', 'expense_date', 'document_path', 'notes'],
    updateFields: ['category', 'description', 'amount_minor', 'currency', 'expense_date', 'document_path', 'notes'],
  },
  notifications: {
    table: 'notifications',
    idField: 'id',
    searchFields: ['title', 'message'],
    sortable: ['created_at', 'event_type'],
    filters: { event_type: ['new_enquiry', 'new_review', 'project_deadline', 'follow_up', 'overdue_invoice', 'payment_recorded', 'announcement', 'admin_operation_failed'] },
    createFields: [],
    updateFields: [],
  },
  activityLogs: {
    table: 'activity_logs',
    idField: 'id',
    searchFields: ['action', 'entity_type', 'entity_id'],
    sortable: ['created_at', 'action', 'entity_type'],
    filters: { actor_id: 'uuid', entity_type: 'text' },
    createFields: [],
    updateFields: [],
  },
  settings: {
    table: 'business_settings',
    idField: 'key',
    searchFields: ['key'],
    sortable: ['key', 'updated_at'],
    filters: {},
    createFields: ['key', 'value'],
    updateFields: ['value'],
  },
}

function getServiceClient() {
  const url = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!url || !key) throw new RequestError('Admin business service is not configured.', 500, 'CONFIGURATION_ERROR')
  return createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } })
}

async function authorizeAdmin(request: Request) {
  const authorization = request.headers.get('authorization')
  const url = Deno.env.get('SUPABASE_URL')
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY')
  if (!authorization?.startsWith('Bearer ')) {
    throw new RequestError('Administrator authentication is required.', 401, 'AUTH_REQUIRED')
  }
  if (!url || !anonKey) throw new RequestError('Administrator verification is not configured.', 500, 'CONFIGURATION_ERROR')

  const authClient = createClient(url, anonKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: authorization } },
  })
  const { data, error } = await authClient.auth.getUser()
  if (error) {
    throw new RequestError('The administrator session is invalid or expired. Sign in again.', 401, 'AUTH_REQUIRED')
  }
  if (!isVerifiedAdmin(data?.user)) {
    throw new RequestError('Administrator access is required.', 403, 'PERMISSION_DENIED')
  }
  return data.user
}

async function recordActivity(service: ReturnType<typeof getServiceClient>, userId: string, action: string, entity: string, entityId: unknown) {
  const { error } = await service.from('activity_logs').insert({
    actor_id: userId,
    action,
    entity_type: entity,
    entity_id: entityId == null ? null : String(entityId),
  })
  if (error) {
    const classified = databaseRequestError(error, 'The activity record could not be saved.')
    throw new RequestError(
      `${classified.message} The change may have completed; verify the record before retrying.`,
      classified.status,
      classified.code,
    )
  }
}

async function listRecords(service: ReturnType<typeof getServiceClient>, entityName: string, config: typeof entities[keyof typeof entities], body: RequestBody) {
  const page = parsePage(body.page, 1, 100_000, 'Page')
  const pageSize = parsePage(body.pageSize, 25, 100, 'Page size')
  const filters = body.filters === undefined ? {} : objectValue(body.filters)
  let query = service.from(config.table).select('*', { count: 'exact' })

  for (const [field, value] of Object.entries(filters)) {
    validateFilterValue(field, value, config.filters)
    query = query.eq(field, value)
  }

  const search = validateSearch(body.search)
  if (search && config.searchFields.length) {
    const pattern = `%${search.replace(/[%_]/g, '\\$&')}%`
    query = query.or(config.searchFields.map((field) => `${field}.ilike.${pattern}`).join(','))
  }

  const requestedSort = typeof body.sortBy === 'string' ? body.sortBy : ''
  const sortBy = config.sortable.includes(requestedSort) ? requestedSort : config.sortable[0]
  const ascending = body.ascending === true
  const offset = (page - 1) * pageSize
  const { data, error, count } = await query
    .order(sortBy, { ascending })
    .order(config.idField, { ascending: false })
    .range(offset, offset + pageSize - 1)
  if (error) throw databaseRequestError(error, 'Unable to load the requested business records.')
  if (!Array.isArray(data) || !Number.isSafeInteger(count)) {
    throw new RequestError('The business service returned an invalid list response.', 500)
  }

  return {
    records: data,
    pagination: { page, pageSize, total: count, totalPages: Math.ceil(count / pageSize) },
  }
}

async function getRecord(service: ReturnType<typeof getServiceClient>, config: typeof entities[keyof typeof entities], body: RequestBody) {
  const id = body.id
  if (typeof id !== 'string' || id.length < 1 || id.length > 200) {
    throw new RequestError('A valid record ID is required.')
  }
  const { data, error } = await service.from(config.table)
    .select('*')
    .eq(config.idField, id)
    .maybeSingle()
  if (error) throw databaseRequestError(error, 'Unable to load the requested record.')
  if (!data) throw new RequestError('The requested record was not found.', 404)
  return data
}

async function deleteLineItem(service: ReturnType<typeof getServiceClient>, userId: string, entityName: string, config: typeof entities[keyof typeof entities], body: RequestBody) {
  if (entityName !== 'quotationItems' && entityName !== 'invoiceItems') {
    throw new RequestError('Deletion is only supported for draft financial line items.')
  }
  const id = body.id
  if (typeof id !== 'string' || id.length > 100) throw new RequestError('A valid line item ID is required.')
  const { data: item, error: itemError } = await service.from(config.table)
    .select(entityName === 'quotationItems' ? 'quotation_id' : 'invoice_id')
    .eq(config.idField, id)
    .maybeSingle()
  if (itemError) throw databaseRequestError(itemError, 'Unable to load the line item.')
  if (!item) throw new RequestError('The line item was not found.', 404)
  const parentId = entityName === 'quotationItems' ? item.quotation_id : item.invoice_id
  await assertDraftParent(service, entityName, parentId)
  const { error } = await service.from(config.table).delete().eq(config.idField, id)
  if (error) throw databaseRequestError(error, 'Unable to delete the draft line item.', 400)
  await recordActivity(service, userId, 'delete_line_item', entityName, id)
  return { deleted: true }
}

async function deleteMedia(service: ReturnType<typeof getServiceClient>, userId: string, body: RequestBody) {
  const id = body.id
  if (typeof id !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    throw new RequestError('A valid media ID is required.')
  }
  const { data: asset, error: assetError } = await service.from('media_assets')
    .select('id, bucket, object_path')
    .eq('id', id)
    .maybeSingle()
  if (assetError) throw databaseRequestError(assetError, 'Unable to load the media record.')
  if (!asset) throw new RequestError('The media record was not found.', 404)
  if (asset.bucket !== 'site-media') {
    throw new RequestError('Only public site-media files can be deleted from this module.', 403, 'PERMISSION_DENIED')
  }

  const { error: storageError } = await service.storage.from(asset.bucket).remove([asset.object_path])
  if (storageError) throw new RequestError('Unable to remove the media storage object.', 500, 'STORAGE_ERROR')
  const { error: deleteError } = await service.from('media_assets').delete().eq('id', id)
  if (deleteError) {
    throw new RequestError('The file was removed, but its media record could not be deleted. Refresh the library before retrying.', 500, 'PARTIAL_FAILURE')
  }
  await recordActivity(service, userId, 'delete', 'media', id)
  return { deleted: true }
}

async function assertDraftParent(service: ReturnType<typeof getServiceClient>, entityName: string, parentId: unknown) {
  const isQuotationItem = entityName === 'quotationItems'
  const parentTable = isQuotationItem ? 'quotations' : 'invoices'
  const parentField = isQuotationItem ? 'quotation_id' : 'invoice_id'
  if (typeof parentId !== 'string') throw new RequestError('A parent record is required.')
  const { data, error } = await service.from(parentTable).select('status').eq('id', parentId).maybeSingle()
  if (error) throw databaseRequestError(error, 'Unable to verify the parent financial record.')
  if (!data || data.status !== 'draft') {
    throw new RequestError('Line items can only be changed while the parent record is a draft.', 409)
  }
  return parentField
}

async function createRecord(service: ReturnType<typeof getServiceClient>, userId: string, entityName: string, config: typeof entities[keyof typeof entities], body: RequestBody) {
  if (!config.createFields.length) throw new RequestError('Creating this record is not supported.')
  const fields = pickFields(body.fields, config.createFields)
  if (entityName === 'media') validateMediaFields(fields)
  if (entityName === 'sitePages' && fields.draft_content !== undefined) {
    fields.draft_content = validatePageContent(fields.draft_content)
  }
  if (entityName === 'quotationItems' || entityName === 'invoiceItems') {
    const parentId = entityName === 'quotationItems' ? fields.quotation_id : fields.invoice_id
    await assertDraftParent(service, entityName, parentId)
    Object.assign(fields, computeLineItem(fields))
  }
  if (entityName === 'sitePages' || entityName === 'quotations' || entityName === 'invoices' || entityName === 'projects') {
    fields.created_by = userId
  }
  const { data, error } = await service.from(config.table).insert(fields).select('*').single()
  if (error) throw databaseRequestError(error, 'Unable to create the requested record. Check required fields and existing records.', 400)
  await recordActivity(service, userId, 'create', entityName, data[config.idField])
  return data
}

async function updateRecord(service: ReturnType<typeof getServiceClient>, userId: string, entityName: string, config: typeof entities[keyof typeof entities], body: RequestBody) {
  if (!config.updateFields.length) throw new RequestError('Updating this record is not supported.')
  const id = body.id
  if (typeof id !== 'string' || id.length > 100) throw new RequestError('A valid record ID is required.')
  const fields = pickFields(body.fields, config.updateFields)
  if ((entityName === 'sitePages') && fields.draft_content !== undefined) {
    fields.draft_content = validatePageContent(fields.draft_content)
  }
  if (entityName === 'quotationItems' || entityName === 'invoiceItems') {
    const { data: item, error: itemError } = await service.from(config.table)
      .select(entityName === 'quotationItems' ? 'quotation_id' : 'invoice_id')
      .eq(config.idField, id)
      .maybeSingle()
    if (itemError) throw databaseRequestError(itemError, 'Unable to load the requested line item.')
    if (!item) throw new RequestError('The requested line item was not found.', 404)
    const parentId = entityName === 'quotationItems' ? item.quotation_id : item.invoice_id
    await assertDraftParent(service, entityName, parentId)
    Object.assign(fields, computeLineItem(fields))
  }
  if (entityName === 'quotations' || entityName === 'invoices') {
    const { data: current, error: currentError } = await service.from(config.table)
      .select('status')
      .eq(config.idField, id)
      .maybeSingle()
    if (currentError) throw databaseRequestError(currentError, 'Unable to load the financial record.')
    if (!current) throw new RequestError('The financial record was not found.', 404)
    if (current.status !== 'draft') {
      throw new RequestError('Issued financial records are immutable; create a revision instead of editing history.', 409)
    }
  }
  if (entityName === 'sitePages') fields.updated_by = userId
  const { data, error } = await service.from(config.table)
    .update(fields)
    .eq(config.idField, id)
    .select('*')
    .maybeSingle()
  if (error) throw databaseRequestError(error, 'Unable to update the requested record.', 400)
  if (!data) throw new RequestError('The requested record was not found.', 404)
  await recordActivity(service, userId, 'update', entityName, id)
  return data
}

async function archiveRecord(service: ReturnType<typeof getServiceClient>, userId: string, entityName: string, config: typeof entities[keyof typeof entities], body: RequestBody) {
  if (!config.archiveField) throw new RequestError('Archiving this record is not supported.')
  const id = body.id
  if (typeof id !== 'string' || id.length > 100) throw new RequestError('A valid record ID is required.')
  const value = config.archiveValue === 'now' ? new Date().toISOString() : config.archiveValue
  const { data, error } = await service.from(config.table)
    .update({ [config.archiveField]: value })
    .eq(config.idField, id)
    .select('*')
    .maybeSingle()
  if (error) throw databaseRequestError(error, 'Unable to archive the requested record.', 400)
  if (!data) throw new RequestError('The requested record was not found.', 404)
  await recordActivity(service, userId, 'archive', entityName, id)
  return data
}

async function updatePageStatus(service: ReturnType<typeof getServiceClient>, userId: string, body: RequestBody, status: 'published' | 'draft') {
  const id = body.id
  if (typeof id !== 'string') throw new RequestError('A valid page ID is required.')
  const { data: page, error: pageError } = await service.from('site_pages')
    .select('id, slug, title, version, draft_content, draft_seo')
    .eq('id', id)
    .maybeSingle()
  if (pageError) throw databaseRequestError(pageError, 'Unable to load the page for publishing.')
  if (!page) throw new RequestError('The requested page was not found.', 404)

  const nextVersion = page.version + 1
  const updates = status === 'published'
    ? {
      status,
      published_content: validatePageContent(page.draft_content),
      published_seo: objectValue(page.draft_seo),
      published_at: new Date().toISOString(),
      version: nextVersion,
      updated_by: userId,
    }
    : { status, published_at: null, version: nextVersion, updated_by: userId }
  const { data, error } = await service.from('site_pages')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw databaseRequestError(error, 'Unable to update the page publication state.', 400)

  const { error: versionError } = await service.from('site_page_versions').insert({
    page_id: id,
    version: nextVersion,
    status,
    content: status === 'published' ? updates.published_content : page.draft_content,
    seo: status === 'published' ? updates.published_seo : page.draft_seo,
    created_by: userId,
  })
  if (versionError) throw databaseRequestError(versionError, 'The page changed, but its version history could not be saved.')
  await recordActivity(service, userId, status === 'published' ? 'publish' : 'unpublish', 'sitePages', id)
  return data
}

async function restorePageVersion(service: ReturnType<typeof getServiceClient>, userId: string, body: RequestBody) {
  const id = body.id
  const version = body.version
  if (typeof id !== 'string' || !Number.isSafeInteger(version) || Number(version) < 1) {
    throw new RequestError('A valid page and version are required.')
  }
  const { data: snapshot, error: snapshotError } = await service.from('site_page_versions')
    .select('content, seo')
    .eq('page_id', id)
    .eq('version', version)
    .maybeSingle()
  if (snapshotError) throw databaseRequestError(snapshotError, 'Unable to load the requested page version.')
  if (!snapshot) throw new RequestError('The requested page version was not found.', 404)
  const { data, error } = await service.from('site_pages')
    .update({
      draft_content: validatePageContent(snapshot.content),
      draft_seo: objectValue(snapshot.seo),
      updated_by: userId,
    })
    .eq('id', id)
    .select('*')
    .maybeSingle()
  if (error) throw databaseRequestError(error, 'Unable to restore the page draft.', 400)
  if (!data) throw new RequestError('The requested page was not found.', 404)
  await recordActivity(service, userId, 'restore_draft_version', 'sitePages', id)
  return data
}

async function updateQuotationState(service: ReturnType<typeof getServiceClient>, userId: string, body: RequestBody, action: string) {
  const id = body.id
  if (typeof id !== 'string') throw new RequestError('A valid quotation ID is required.')
  const { data: quote, error: quoteError } = await service.from('quotations')
    .select('id, status, valid_until')
    .eq('id', id)
    .maybeSingle()
  if (quoteError) throw databaseRequestError(quoteError, 'Unable to load the quotation.')
  if (!quote) throw new RequestError('The quotation was not found.', 404)

  let status: string
  const updates: Record<string, unknown> = {}
  if (action === 'send-quotation') {
    if (quote.status !== 'draft') throw new RequestError('Only draft quotations can be sent.', 409)
    const { count, error } = await service.from('quotation_items').select('id', { count: 'exact', head: true }).eq('quotation_id', id)
    if (error) throw databaseRequestError(error, 'Unable to verify quotation line items.')
    if (!count) throw new RequestError('Add at least one line item before sending the quotation.')
    status = 'sent'
  } else if (action === 'accept-quotation') {
    if (quote.status !== 'sent' || (quote.valid_until && quote.valid_until < new Date().toISOString().slice(0, 10))) {
      throw new RequestError('Only a current sent quotation can be accepted.', 409)
    }
    status = 'accepted'
    updates.accepted_at = new Date().toISOString()
  } else if (action === 'reject-quotation') {
    if (quote.status !== 'sent') throw new RequestError('Only sent quotations can be rejected.', 409)
    status = 'rejected'
  } else {
    throw new RequestError('Unsupported quotation action.')
  }
  updates.status = status
  const { data, error } = await service.from('quotations')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single()
  if (error) throw databaseRequestError(error, 'Unable to update quotation status.', 400)
  await recordActivity(service, userId, action, 'quotations', id)
  return data
}

async function handleAction(request: Request, body: RequestBody) {
  const user = await authorizeAdmin(request)
  const service = getServiceClient()
  const action = typeof body.action === 'string' ? body.action : ''

  if (action === 'dashboard-summary') {
    const result = await service.rpc('admin_business_dashboard_summary')
    if (result.error || !result.data) {
      if (result.error) {
        throw databaseRequestError(result.error, 'Unable to load the administrator dashboard summary.')
      }
      throw new RequestError('The administrator dashboard summary is empty.', 500, 'INVALID_RESPONSE')
    }
    return result.data
  }

  if (action === 'record-payment') {
    const requestId = validatePaymentRequestId(body)
    const result = await service.rpc('record_admin_payment', {
      p_invoice_id: body.invoiceId ?? null,
      p_project_id: body.projectId ?? null,
      p_customer_id: body.customerId,
      p_amount_minor: body.amountMinor,
      p_payment_method: body.paymentMethod,
      p_request_id: requestId,
      p_transaction_reference: body.transactionReference ?? null,
      p_paid_at: body.paidAt ?? new Date().toISOString(),
      p_notes: body.notes ?? '',
    })
    if (result.error) throw databaseRequestError(result.error, 'Unable to record the payment. Verify the outstanding balance and payment details.', 400)
    await recordActivity(service, user.id, 'record_payment', 'payments', result.data)
    return { paymentId: result.data }
  }

  if (action === 'link-unallocated-payment') {
    const allocation = validateUnallocatedPaymentLink(body)
    const result = await service.rpc('link_admin_unallocated_payment', {
      p_payment_id: allocation.paymentId,
      p_invoice_id: allocation.invoiceId,
      p_project_id: allocation.projectId,
    })
    if (result.error) {
      throw databaseRequestError(result.error, 'Unable to link the payment. Verify its customer and outstanding balance.', 400)
    }
    await recordActivity(service, user.id, 'link_unallocated_payment', 'payments', result.data)
    return { paymentId: result.data }
  }

  if (action === 'convert-quotation') {
    const result = await service.rpc('convert_accepted_quotation_to_invoice', {
      p_quotation_id: body.id,
      p_due_date: body.dueDate ?? null,
    })
    if (result.error) throw databaseRequestError(result.error, 'Unable to convert the accepted quotation to an invoice.', 400)
    await recordActivity(service, user.id, 'convert_to_invoice', 'quotations', body.id)
    return { invoiceId: result.data }
  }

  if (['send-quotation', 'accept-quotation', 'reject-quotation'].includes(action)) {
    return updateQuotationState(service, user.id, body, action)
  }
  if (action === 'publish-page') return updatePageStatus(service, user.id, body, 'published')
  if (action === 'unpublish-page') return updatePageStatus(service, user.id, body, 'draft')
  if (action === 'restore-page-version') return restorePageVersion(service, user.id, body)
  if (action === 'delete-media') return deleteMedia(service, user.id, body)
  if (action === 'mark-notification-read' || action === 'mark-all-notifications-read') {
    const query = service.from('notifications').update({ read_at: new Date().toISOString() }).is('read_at', null)
    const result = action === 'mark-notification-read'
      ? await query.eq('id', body.id).select('id').maybeSingle()
      : await query.select('id')
    if (result.error) throw databaseRequestError(result.error, 'Unable to update notifications.')
    return action === 'mark-notification-read' ? { notification: result.data } : { updated: result.data.length }
  }

  const entityName = typeof body.entity === 'string' ? body.entity : ''
  const config = entities[entityName as keyof typeof entities]
  if (!config) throw new RequestError('Unsupported business module.')
  if (action === 'list') return listRecords(service, entityName, config, body)
  if (action === 'get') return getRecord(service, config, body)
  if (action === 'create') return createRecord(service, user.id, entityName, config, body)
  if (action === 'update') return updateRecord(service, user.id, entityName, config, body)
  if (action === 'archive') return archiveRecord(service, user.id, entityName, config, body)
  if (action === 'delete-line-item') return deleteLineItem(service, user.id, entityName, config, body)
  throw new RequestError('Unknown admin business action.')
}

Deno.serve(async (request) => {
  const origin = request.headers.get('origin')
  const corsHeaders = getCorsHeaders(origin, allowedOrigins)
  const jsonResponse = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  })

  if (!isCorsOriginAllowed(origin, allowedOrigins)) {
    return jsonResponse({ error: 'This origin is not allowed.', code: 'ORIGIN_NOT_ALLOWED' }, 403)
  }
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return jsonResponse({ error: 'Method not allowed.' }, 405)

  let body: RequestBody
  try {
    const requestText = await request.text()
    if (requestText.length > 64 * 1024) return jsonResponse({ error: 'Request is too large.' }, 413)
    const parsedBody = JSON.parse(requestText)
    body = objectValue(parsedBody) as RequestBody
  } catch (error) {
    if (error instanceof RequestError) return jsonResponse({ error: error.message, code: error.code }, error.status)
    return jsonResponse({ error: 'The request body is not valid JSON.' }, 400)
  }

  try {
    return jsonResponse(await handleAction(request, body))
  } catch (error) {
    if (error instanceof RequestError) return jsonResponse({ error: error.message, code: error.code }, error.status)
    console.error('Admin business operation failed.')
    return jsonResponse({ error: 'Unable to complete the admin request.', code: 'SERVER_ERROR' }, 500)
  }
})
