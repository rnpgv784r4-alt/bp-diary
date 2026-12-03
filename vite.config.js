import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// base: './' keeps every asset path relative, so the site works at
// https://<username>.github.io/<repo-name>/ without broken links.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
})
