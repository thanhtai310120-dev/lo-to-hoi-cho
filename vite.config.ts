import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// base './' để bản build chạy được ở cả tên miền gốc lẫn thư mục con.
export default defineConfig({ base: './', plugins: [react(), tailwindcss()], build: { chunkSizeWarningLimit: 700 } })
