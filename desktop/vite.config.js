import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

function bundledNotices() {
  const licenseFiles = [
    './NOTICES.txt',
    '../web/public/assets/fonts/Inter-OFL.txt',
    '../web/public/assets/fonts/Barlow-Condensed-OFL.txt',
  ]
  return {
    name: 'bundled-notices',
    generateBundle() {
      const source = licenseFiles.map(file => readFileSync(new URL(file, import.meta.url), 'utf8').trim()).join('\n\n')
      this.emitFile({ type: 'asset', fileName: 'NOTICES.txt', source: source + '\n' })
      this.emitFile({ type: 'asset', fileName: 'app-icon.png', source: readFileSync(new URL('../web/public/icon-192.png', import.meta.url)) })
    },
  }
}

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  publicDir: false,
  envDir: false,
  envPrefix: 'MAMBO_DESKTOP_',
  plugins: [bundledNotices()],
  build: { target: ['edge109', 'safari16.4'] },
  resolve: {
    // The desktop bundle omits the website's hero images.
    alias: {
      '/assets/mambo-purple-sunset.png': fileURLToPath(new URL('./empty.svg', import.meta.url)),
      '/assets/mambo-orz-track.webp': fileURLToPath(new URL('./empty.svg', import.meta.url)),
    },
  },
})
