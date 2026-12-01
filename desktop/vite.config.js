import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  publicDir: false,
  envDir: false,
  envPrefix: 'MAMBO_DESKTOP_',
  build: { target: 'edge109' },
  resolve: {
    // The desktop bundle uses system fonts and omits the website's hero images.
    alias: {
      '/assets/mambo-purple-sunset.png': fileURLToPath(new URL('./empty.svg', import.meta.url)),
      '/assets/mambo-orz-track.webp': fileURLToPath(new URL('./empty.svg', import.meta.url)),
    },
  },
})
