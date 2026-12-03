import test from 'node:test'
import assert from 'node:assert/strict'
import { validateViteEnvironment } from './viteEnvironment.mjs'

const testUrl = 'https://otrcwunjkjpnmzpmdlut.supabase.co'
const productionUrl = 'https://lwkqowabpzdkjxedieua.supabase.co'

test('local Customer dev server rejects production Supabase configuration', () => {
  assert.throws(
    () => validateViteEnvironment({ command: 'serve', mode: 'development', supabaseUrl: productionUrl }),
    /isolated Supabase/i,
  )
  assert.doesNotThrow(
    () => validateViteEnvironment({ command: 'serve', mode: 'test', supabaseUrl: testUrl }),
  )
})

test('Customer builds reject test mode and the TEST Supabase project', () => {
  assert.throws(
    () => validateViteEnvironment({ command: 'build', mode: 'test', supabaseUrl: testUrl }),
    /TEST Supabase/i,
  )
  assert.throws(
    () => validateViteEnvironment({ command: 'build', mode: 'production', supabaseUrl: testUrl }),
    /TEST Supabase/i,
  )
  assert.doesNotThrow(
    () => validateViteEnvironment({ command: 'build', mode: 'production', supabaseUrl: productionUrl }),
  )
})
