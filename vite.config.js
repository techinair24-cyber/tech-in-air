import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { cp, mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, resolve } from 'node:path'
import process from 'node:process'
import { getPublicSeoPaths, getSeoMetadata, renderSeoHead } from './src/seo.js'
import { validateViteEnvironment } from './src/lib/viteEnvironment.mjs'

function routeSeoPages() {
  return {
    name: 'route-seo-pages',
    apply: 'build',
    async writeBundle(options) {
      const outputDirectory = options.dir || resolve(process.cwd(), 'dist')
      const template = await readFile(resolve(outputDirectory, 'index.html'), 'utf8')
      const marker = /<!-- SEO_METADATA_START -->[\s\S]*?<!-- SEO_METADATA_END -->/
      if (!marker.test(template)) {
        throw new Error('Unable to generate route SEO pages: SEO metadata markers are missing.')
      }

      for (const path of getPublicSeoPaths().filter((route) => route !== '/')) {
        const metadata = getSeoMetadata(path)
        let html = template.replace(
          marker,
          `<!-- SEO_METADATA_START -->\n    ${renderSeoHead(metadata)}\n    <!-- SEO_METADATA_END -->`,
        )
        if (path === '/about') {
          const aboutMarkup = `<main>
            <header><p>About Tech in Air</p><h1>Built on ideas. Driven by purpose.</h1><p>Tech in Air is an independent technology initiative focused on transforming ideas into practical digital solutions through creativity, engineering and innovation.</p></header>
            <section><p>Our Story</p><h2>Every innovation begins with an idea.</h2><p>Tech in Air was established in August 2026 with a purpose to transform technical knowledge and creative ideas into meaningful digital experiences.</p><p>What began as an independent technology initiative continues to evolve through practical software development, creative exploration and a commitment to innovation.</p><p>At its core, Tech in Air believes that technology should be useful, accessible and designed with purpose.</p></section>
            <section><p>The Founder</p><h2>The vision behind Tech in Air.</h2><h3>Tibin P Samuel</h3><p>Founder &amp; Developer, Tech in Air</p><p>The founder of Tech in Air drives its creative vision, technical development and continued exploration of meaningful digital solutions.</p></section>
            <section><p>What Drives Us</p><h2>Purpose beyond technology.</h2><h3>Our Mission</h3><p>Make technology accessible, practical and meaningful.</p><p>Our mission is to develop reliable digital solutions that simplify challenges, support creativity and transform ideas into useful technology.</p><h3>Our Vision</h3><p>Build a future shaped by meaningful innovation.</p><p>Our vision is to create an evolving technology ecosystem that brings together intelligent software, creative engineering and accessible digital experiences.</p></section>
          </main>`
          html = html.replace('<div id="root"></div>', `<div id="root">${aboutMarkup}</div>`)
        }
        const routeFile = resolve(outputDirectory, path.slice(1), 'index.html')
        await mkdir(dirname(routeFile), { recursive: true })
        await writeFile(routeFile, html)
      }

      // Vite copies only one of the case-distinct public directories.
      await cp(resolve(process.cwd(), 'public'), outputDirectory, {
        recursive: true,
        force: false,
      })
    },
  }
}

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  validateViteEnvironment({
    command,
    mode,
    supabaseUrl: process.env.VITE_SUPABASE_URL ?? env.VITE_SUPABASE_URL,
  })
  return {
    publicDir: 'Public',
    plugins: [react(), routeSeoPages()],
    server: {
      port: 5173
    }
  }
})
