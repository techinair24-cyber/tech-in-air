import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const migrationPath = new URL(
  '../migrations/20261203190000_customer_account_v2.sql',
  import.meta.url
)
const ownershipPersistenceMigrationPath = new URL(
  '../migrations/20261215193000_persist_authenticated_store_order_ownership.sql',
  import.meta.url
)
const registrationLifecycleMigrationPath = new URL(
  '../migrations/20261205125500_customer_registration_lifecycle.sql',
  import.meta.url
)

test('Customer Account V2 migration declares Store dependencies and RLS', async () => {
  const sql = await readFile(migrationPath, 'utf8')
  assert.match(sql, /to_regclass\('public\.store_orders'\)/)
  assert.match(sql, /to_regprocedure\('public\.get_store_order_status\(text,text\)'\)/)
  assert.match(sql, /ALTER TABLE public\.customer_profiles ENABLE ROW LEVEL SECURITY/)
  assert.match(sql, /CREATE POLICY customer_profiles_self/)
})

test('Customer Account V2 profile initialization repairs placeholder names', async () => {
  const sql = await readFile(migrationPath, 'utf8')
  assert.match(sql, /public\.customer_profiles\.full_name = 'Customer'[\s\S]*?EXCLUDED\.full_name <> 'Customer'[\s\S]*?THEN EXCLUDED\.full_name/)
})

test('Customer V2 order RPCs sort JSON rows by the quoted createdAt alias', async () => {
  const sql = await readFile(migrationPath, 'utf8')
  const orderings = sql.match(/row_to_json\(r\) ORDER BY r\."createdAt" DESC/g) || []

  assert.equal(orderings.length, 2)
  assert.doesNotMatch(sql, /row_to_json\(r\) ORDER BY r\.created_at DESC/)
})

test('Customer Account V2 claim and ownership operations are concurrency-safe', async () => {
  const sql = await readFile(migrationPath, 'utf8')
  assert.match(sql, /INSERT INTO public\.store_customer_ownership[\s\S]*?ON CONFLICT \(order_id\) DO NOTHING/)
  assert.match(sql, /SELECT customer_id INTO v_existing/)
  assert.match(sql, /already_claimed_by_other_customer/)
  assert.match(sql, /pg_catalog\.format\([\s\S]*?%I\.digest\(\$1, \$2\)/)
  assert.match(sql, /SET search_path = ''[\s\S]*?EXECUTE pg_catalog\.format/)
})

test('Customer Account V2 revokes broad RPC and notification privileges', async () => {
  const sql = await readFile(migrationPath, 'utf8')
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.link_store_order_to_verified_customer_service\(text, uuid\)[\s\S]*?FROM PUBLIC, anon, authenticated/)
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.enqueue_store_notification\(uuid, text, text\)[\s\S]*?FROM PUBLIC, anon, authenticated/)
  assert.match(sql, /GRANT EXECUTE ON FUNCTION[\s\S]*?TO authenticated/)
})

test('Customer Account V2 privilege statements occur after function creation', async () => {
  const sql = await readFile(migrationPath, 'utf8')
  const createLink = sql.indexOf(
    'CREATE OR REPLACE FUNCTION public.link_store_order_to_verified_customer('
  )
  const revokeLink = sql.indexOf(
    'REVOKE ALL ON FUNCTION public.link_store_order_to_verified_customer(text)'
  )
  assert.ok(createLink >= 0)
  assert.ok(revokeLink > createLink)

  const revokeCustomerIsVerified = sql.indexOf(
    'REVOKE ALL ON FUNCTION public.customer_is_verified()'
  )
  const createCustomerIsVerified = sql.indexOf(
    'CREATE OR REPLACE FUNCTION public.customer_is_verified()'
  )
  assert.ok(revokeCustomerIsVerified > createCustomerIsVerified)
})

test('Customer Account V2 revokes direct profile mutations and trigger privileges', async () => {
  const sql = await readFile(migrationPath, 'utf8')
  assert.doesNotMatch(sql, /GRANT SELECT, INSERT, UPDATE ON TABLE public\.customer_profiles/)
  assert.doesNotMatch(sql, /GRANT SELECT ON TABLE public\.store_notification_preferences/)
  assert.match(sql, /GRANT SELECT ON TABLE public\.customer_profiles TO authenticated/)
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.touch_customer_updated_at\(\)/)
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.store_customer_notification_trigger\(\)/)
})

test('Customer Account V2 grants the notification processor access to queue tables', async () => {
  const sql = await readFile(migrationPath, 'utf8')
  assert.match(sql, /GRANT SELECT ON TABLE public\.customer_profiles TO service_role/)
  assert.match(sql, /GRANT SELECT, UPDATE ON TABLE public\.store_notification_outbox TO service_role/)
  assert.match(sql, /GRANT INSERT ON TABLE public\.store_notification_delivery_history TO service_role/)
})

test('ownership migration preserves explicit registration and revokes order-number-only linking', async () => {
  const sql = await readFile(ownershipPersistenceMigrationPath, 'utf8')
  const lifecycleSql = await readFile(registrationLifecycleMigrationPath, 'utf8')
  const serviceFunction = lifecycleSql.match(
    /CREATE OR REPLACE FUNCTION public\.link_store_order_to_verified_customer_service\([\s\S]*?AS \$\$([\s\S]*?)\$\$;/
  )

  assert.ok(serviceFunction)
  assert.match(serviceFunction[1], /FROM auth\.users\s+WHERE id = p_customer_id/)
  assert.match(serviceFunction[1], /terms_accepted_at IS NOT NULL/)
  assert.match(serviceFunction[1], /privacy_accepted_at IS NOT NULL/)
  assert.match(serviceFunction[1], /RETURN false/)
  assert.doesNotMatch(serviceFunction[1], /INSERT INTO public\.customer_profiles/)
  assert.doesNotMatch(sql, /CREATE OR REPLACE FUNCTION public\.link_store_order_to_verified_customer_service/)
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.link_store_order_to_verified_customer\(text\)\s+FROM PUBLIC, anon, authenticated, service_role/)
})
