import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  define: { global: 'globalThis', 'process.env': '{}' },
  build: { commonjsOptions: { transformMixedEsModules: true } },
  optimizeDeps: {
    exclude: ['ketcher-standalone', 'indigo-ketcher'],
    include: ['@babel/runtime/regenerator', ...['asyncToGenerator', 'classCallCheck', 'createClass', 'defineProperty', 'objectWithoutProperties', 'slicedToArray'].map(n => `@babel/runtime/helpers/${n}`)],
  },
  server: {
    host: '127.0.0.1', port: 5180, strictPort: true,
    proxy: { '/api': { target: process.env.RECOGNIZER_URL || 'http://127.0.0.1:8123' } },
  },
})
