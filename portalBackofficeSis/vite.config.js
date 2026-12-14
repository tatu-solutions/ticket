import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (id.includes('react-dom') || id.includes('react-router') || id.includes('/react/')) return 'vendor-react'
          if (id.includes('recharts') || id.includes('d3-')) return 'vendor-charts'
          if (id.includes('lucide-react') || id.includes('sweetalert2') || id.includes('react-hot-toast')) return 'vendor-ui'
          if (id.includes('axios') || id.includes('zustand') || id.includes('date-fns')) return 'vendor-data'
          return undefined
        },
      },
    },
  },
  server: {
    port: 5175,
    proxy: {
      '/api': {
        target: 'http://localhost:4003',
        changeOrigin: true
      }
    }
  }
})
