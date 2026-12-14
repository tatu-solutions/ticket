import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined
          if (id.includes('react-dom') || id.includes('react-router') || id.includes('/react/')) return 'vendor-react'
          if (id.includes('antd') || id.includes('@ant-design') || id.includes('rc-')) return 'vendor-antd'
          if (id.includes('recharts') || id.includes('d3-')) return 'vendor-charts'
          if (id.includes('quill')) return 'vendor-editor'
          if (id.includes('jspdf') || id.includes('html2canvas') || id.includes('papaparse')) return 'vendor-export'
          if (id.includes('gantt-task-react')) return 'vendor-gantt'
          if (id.includes('lucide-react') || id.includes('sweetalert2') || id.includes('react-hot-toast')) return 'vendor-ui'
          if (id.includes('axios') || id.includes('zustand') || id.includes('socket.io') || id.includes('date-fns') || id.includes('i18next')) return 'vendor-data'
          return undefined
        },
      },
    },
  },
  optimizeDeps: {
    force: true,
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:4003',
        changeOrigin: true,
      },
    },
  },
})
