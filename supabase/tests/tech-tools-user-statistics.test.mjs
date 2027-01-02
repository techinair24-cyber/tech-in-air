import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const migrationPath = new URL(
  '../migrations/20270102131500_public_tech_tools_user_count.sql',
  import.meta.url,
)
const functionPath = new URL(
  '../functions/tech-tools-user-stats/index.ts',
  import.meta.url,
)

test('public Tech Tools RPC aggregates only eligible accounts', async () => {
  const sql = await readFile(migrationPath, 'utf8')
  assert.match(sql, /CREATE OR REPLACE FUNCTION public\.get_public_tech_tools_user_count/)
  assert.match(sql, /p\.account_status = 'active'/)
  assert.match(sql, /p\.is_test_account = false/)
  assert.match(sql, /u\.email_confirmed_at IS NOT NULL/)
  assert.match(sql, /REVOKE ALL ON FUNCTION public\.get_public_tech_tools_user_count/)
  assert.match(sql, /GRANT EXECUTE ON FUNCTION public\.get_public_tech_tools_user_count[\s\S]*TO service_role/)
})

test('Tech Tools public stats function never returns customer details', async () => {
  const source = await readFile(functionPath, 'utf8')
  assert.match(source, /get_public_tech_tools_user_count/)
  assert.doesNotMatch(source, /customer_profiles/)
  assert.doesNotMatch(source, /SUPABASE_ANON_KEY/)
  assert.doesNotMatch(source, /full_name|mobile_phone|email/)
})
