/**
 * The desktop app's server bundle: server/main.ts and every package it
 * imports in one ESM file, desktop/dist-web/runtime/server.mjs. Electron's
 * Node runs it, so it holds no bare package import and no require():
 * only node: built-ins stay outside.
 */
import { resolve } from 'node:path'
import { defineConfig } from 'vite'

const here = import.meta.dirname

export default defineConfig({
  root: here,
  publicDir: false,
  resolve: {
    alias: [{ find: /^@\//, replacement: `${resolve(here, 'app/_engine')}/` }],
  },
  ssr: { noExternal: true, target: 'node' },
  build: {
    ssr: resolve(here, 'server/main.ts'),
    outDir: resolve(here, 'desktop/dist-web/runtime'),
    emptyOutDir: false,
    minify: false,
    rollupOptions: { output: { format: 'esm', entryFileNames: 'server.mjs', inlineDynamicImports: true } },
  },
})
