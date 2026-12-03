const testProjectRef = 'otrcwunjkjpnmzpmdlut'
const productionProjectRef = 'lwkqowabpzdkjxedieua'

function getProjectRef(supabaseUrl) {
  if (typeof supabaseUrl !== 'string') return ''
  try {
    return new URL(supabaseUrl).hostname.split('.')[0]
  } catch {
    return ''
  }
}

export function validateViteEnvironment({ command, mode, supabaseUrl }) {
  const projectRef = getProjectRef(supabaseUrl)
  if (command === 'serve' && projectRef === productionProjectRef) {
    throw new Error('Local development must use an isolated Supabase project.')
  }
  if (command === 'build' && (mode === 'test' || projectRef === testProjectRef)) {
    throw new Error('Production builds must not use TEST Supabase configuration.')
  }
}
