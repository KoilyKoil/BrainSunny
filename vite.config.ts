import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_SUPABASE_')
  const url = env.VITE_SUPABASE_URL?.trim()
  const key = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()

  if (process.env.REQUIRE_SUPABASE === '1' || url || key) {
    if (!url || !key) {
      throw new Error('Set both VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY.')
    }
    const endpoint = URL.parse(url)
    if (!endpoint || endpoint.protocol !== 'https:' || endpoint.pathname !== '/' || endpoint.search || endpoint.hash || endpoint.username || endpoint.password) {
      throw new Error('VITE_SUPABASE_URL must be the HTTPS Project URL shown in Supabase Connect.')
    }
    if (!/^sb_publishable_[\w-]+$/.test(key)) {
      throw new Error('VITE_SUPABASE_PUBLISHABLE_KEY must be a Supabase sb_publishable_ key.')
    }
  }

  return {
    base: './',
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(url ?? ''),
      'import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY': JSON.stringify(key ?? ''),
    },
  }
})
