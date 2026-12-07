import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// GeoBuzz web app.
// Dev server proxies nothing: the client talks to the API base URL directly
// (see VITE_API_URL in .env.example), which keeps deploys (Vercel/Netlify) simple.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    open: false,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
