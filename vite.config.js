// vite.config.js
import { resolve } from 'path'
import { defineConfig } from 'vite'

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        login: resolve(__dirname, 'cms-panel/admin.html'),
        panel: resolve(__dirname, 'cms-panel/panel-dashboard.html')
      }
    }
  }
})
