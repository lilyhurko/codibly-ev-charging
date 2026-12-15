import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
  proxy: {
    "/api": {
      //target: "https://codibly-ev-charging.onrender.com",
      target: "http://localhost:3001",
      changeOrigin: true,
    },
  },
},
})
