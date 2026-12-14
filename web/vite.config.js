import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  server: { proxy: { '/api': 'http://127.0.0.1:4400' } },
  plugins: [
    react(),
    tailwindcss(),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (id.includes('recharts')) return 'charts'
          if (id.includes('react-router-dom')) return 'router'
          if (id.includes('react-hot-toast') || id.includes('lucide-react')) return 'ui'
          if (id.includes('react') || id.includes('react-dom')) return 'react-vendor'
          return 'vendor'
        },
      },
    },
  },
})
