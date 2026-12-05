import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const migrationUrl = new URL(
  '../migrations/20261205125500_customer_registration_lifecycle.sql',
  import.meta.url
)
const authContextUrl = new URL(
  '../../src/context/AuthContext.jsx',
  import.meta.url
)
const checkoutHandlerUrl = new URL(
  '../functions/_shared/storeCheckoutHandlers.mjs',
  import.meta.url
)
const checkoutHttpUrl = new URL(
  '../functions/_shared/storeCheckoutHttp.ts',
  import.meta.url
)
const accountMigrationUrl = new URL(
  '../migrations/20261203190000_customer_account_v2.sql',
  import.meta.url
)
const notificationCoreUrl = new URL(
  '../functions/_shared/notificationCore.mjs',
  import.meta.url
)

test('new customer registration requires verified identity and explicit policy acceptance', async () => {
  const sql = await readFile(migrationUrl, 'utf8')
  const registration = sql.slice(
    sql.indexOf('CREATE OR REPLACE FUNCTION public.complete_customer_registration('),
    sql.indexOf('CREATE OR REPLACE FUNCTION public.complete_customer_profile_setup(')
  )

  assert.match(registration, /public\.customer_is_verified\(\)/)
  assert.match(registration, /p_terms_accepted IS DISTINCT FROM true/)
  assert.match(registration, /p_privacy_accepted IS DISTINCT FROM true/)
  assert.match(registration, /terms_accepted_at, privacy_accepted_at/)
  assert.match(registration, /ON CONFLICT \(id\) DO NOTHING/)
  assert.match(registration, /enqueue_customer_notification[\s\S]*?'welcome'/)
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.ensure_customer_profile\(text, text\)[\s\S]*?FROM PUBLIC, anon, authenticated/)
})

test('auth restoration does not auto-create profiles or enqueue welcome email', async () => {
  const source = await readFile(authContextUrl, 'utf8')
  assert.doesNotMatch(source, /ensure_customer_profile/)
  assert.match(source, /if \(!existingProfile\)[\s\S]*?setProfileLoadError\(false\)/)
})

test('order claim and checkout linking cannot create an unregistered customer profile', async () => {
  const sql = await readFile(migrationUrl, 'utf8')
  const claim = sql.slice(
    sql.indexOf('CREATE OR REPLACE FUNCTION public.claim_store_order('),
    sql.indexOf('CREATE OR REPLACE FUNCTION public.get_customer_dashboard(')
  )
  const serviceLink = sql.slice(
    sql.indexOf('CREATE OR REPLACE FUNCTION public.link_store_order_to_verified_customer_service('),
    sql.indexOf('CREATE OR REPLACE FUNCTION public.claim_store_order(')
  )

  assert.match(claim, /IF NOT public\.customer_is_registered\(\)/)
  assert.doesNotMatch(claim, /INSERT INTO public\.customer_profiles/)
  assert.match(serviceLink, /WHERE p\.id = p_customer_id[\s\S]*?p\.account_status <> 'deleted'/)
  assert.match(serviceLink, /terms_accepted_at IS NOT NULL/)
  assert.match(serviceLink, /privacy_accepted_at IS NOT NULL/)
  assert.match(serviceLink, /mobile_phone ~/)
  assert.match(serviceLink, /RETURN false/)
  assert.doesNotMatch(serviceLink, /INSERT INTO public\.customer_profiles/)
})

test('authenticated clients cannot execute order linking; checkout uses the service-only path', async () => {
  const sql = await readFile(migrationUrl, 'utf8')
  const checkoutHandler = await readFile(checkoutHandlerUrl, 'utf8')
  const checkoutHttp = await readFile(checkoutHttpUrl, 'utf8')
  const customerApi = await readFile(
    new URL('../../src/lib/customerApi.js', import.meta.url),
    'utf8'
  )

  assert.match(sql, /REVOKE ALL ON FUNCTION public\.link_store_order_to_verified_customer\(text\)[\s\S]*?FROM PUBLIC, anon, authenticated, service_role/)
  assert.doesNotMatch(sql, /GRANT EXECUTE ON FUNCTION public\.link_store_order_to_verified_customer\(text\)\s+TO authenticated/)
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.link_store_order_to_verified_customer_service\(text, uuid\)\s+TO service_role/)
  assert.doesNotMatch(sql, /GRANT EXECUTE ON FUNCTION public\.link_store_order_to_verified_customer_service\(text, uuid\)\s+TO authenticated/)
  assert.match(checkoutHandler, /service\.rpc\([\s\S]*?'link_store_order_to_verified_customer_service'/)
  assert.match(checkoutHttp, /authClient\.auth\.getUser\(token\)/)
  assert.doesNotMatch(customerApi, /link_store_order_to_verified_customer/)
})

test('deletion requests use the verified session creation time, not a token refresh time', async () => {
  const sql = await readFile(migrationUrl, 'utf8')
  const deletionStart = sql.indexOf(
    'CREATE OR REPLACE FUNCTION public.request_customer_account_deletion('
  )
  const deletion = sql.slice(
    deletionStart,
    sql.indexOf(
      'CREATE OR REPLACE FUNCTION public.request_customer_account_deletion()',
      deletionStart
    )
  )

  assert.match(deletion, /auth\.jwt\(\)->>'session_id'/)
  assert.match(deletion, /FROM auth\.sessions[\s\S]*?WHERE id = v_session_id AND user_id = v_uid/)
  assert.match(deletion, /v_session_created_at < statement_timestamp\(\) - interval '15 minutes'/)
  assert.doesNotMatch(deletion, /auth_time|->>'iat'|refreshed_at/)
  assert.match(deletion, /IF v_profile\.account_status = 'deletion_requested'[\s\S]*?RETURN jsonb_build_object/)
  assert.match(deletion, /deletion_request_reason = v_reason/)
})

test('protected resources require complete verified registration and reject deleted profiles', async () => {
  const sql = await readFile(migrationUrl, 'utf8')
  const registrationCheck = sql.slice(
    sql.indexOf('CREATE OR REPLACE FUNCTION public.customer_is_registered()'),
    sql.indexOf('CREATE OR REPLACE FUNCTION public.get_customer_profile()')
  )
  const setup = sql.slice(
    sql.indexOf('CREATE OR REPLACE FUNCTION public.complete_customer_profile_setup('),
    sql.indexOf('CREATE OR REPLACE FUNCTION public.link_store_order_to_verified_customer(')
  )

  assert.match(registrationCheck, /account_status <> 'deleted'/)
  assert.match(registrationCheck, /terms_accepted_at IS NOT NULL/)
  assert.match(registrationCheck, /privacy_accepted_at IS NOT NULL/)
  assert.match(registrationCheck, /lower\(btrim\(full_name\)\) <> 'customer'/)
  assert.match(registrationCheck, /mobile_phone ~/)
  assert.match(registrationCheck, /public\.customer_is_verified\(\)/)
  assert.match(setup, /terms_accepted_at = coalesce\(terms_accepted_at, now\(\)\)/)
  assert.match(setup, /privacy_accepted_at = coalesce\(privacy_accepted_at, now\(\)\)/)
  assert.match(setup, /lower\(v_name\) = 'customer'/)
})

test('deletion acknowledgement uses an allowed outbox event and existing processor template', async () => {
  const migration = await readFile(migrationUrl, 'utf8')
  const accountMigration = await readFile(accountMigrationUrl, 'utf8')
  const notificationCore = await readFile(notificationCoreUrl, 'utf8')

  assert.match(accountMigration, /event_type text NOT NULL,/)
  assert.doesNotMatch(accountMigration, /event_type text NOT NULL CHECK/)
  assert.match(migration, /'account_deletion_requested', 'email'/)
  assert.match(notificationCore, /account_deletion_requested:\s*\{\s*emailSubject:/)
})

test('pending lifecycle migration retains pgcrypto and quoted dashboard order aliases', async () => {
  const sql = await readFile(migrationUrl, 'utf8')
  assert.match(sql, /FROM pg_catalog\.pg_extension e[\s\S]*?WHERE e\.extname = 'pgcrypto'/)
  assert.match(sql, /row_to_json\(r\) ORDER BY r\."createdAt" DESC/g)
  assert.match(sql, /customer_access_token_hash = v_token_hash/)
})
