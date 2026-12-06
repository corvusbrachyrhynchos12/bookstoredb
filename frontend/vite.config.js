import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// The Flask backend (app.py) runs on :5000 and has no CORS headers,
// so the dev server proxies /api to it and the browser stays same-origin.
const BACKEND_URL = process.env.BACKEND_URL ?? 'http://127.0.0.1:5000'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/api': BACKEND_URL,
    },
  },
  preview: {
    proxy: {
      '/api': BACKEND_URL,
    },
  },
})
