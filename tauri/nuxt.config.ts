export default defineNuxtConfig({
  compatibilityDate: '2025-05-15',
  devtools: { enabled: true },
  ssr: true,
  css: ['~/assets/css/main.css'],
  app: {
    head: {
      title: 'Edge CRX Downloader',
      meta: [
        {
          name: 'description',
          content:
            'Desktop downloader for Microsoft Edge extension CRX files, powered by Nuxt and Tauri.'
        }
      ]
    }
  },
  devServer: {
    host: 'localhost'
  },
  vite: {
    clearScreen: false,
    envPrefix: ['VITE_', 'TAURI_'],
    build: {
      modulePreload: {
        polyfill: false
      }
    },
    server: {
      strictPort: true
    }
  },
  ignore: ['**/src-tauri/**'],
  experimental: {
    payloadExtraction: 'client'
  },
  nitro: {
    preset: 'static'
  }
})
