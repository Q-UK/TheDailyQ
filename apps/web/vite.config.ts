import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// In dev, sign-in (/.auth) and the API live behind the SWA emulator on :4280.
// Proxy them so the app also works if opened directly on Vite's port.
const swaEmulator = 'http://localhost:4280';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/.auth': { target: swaEmulator, autoRewrite: true },
      '/api': { target: swaEmulator },
    },
  },
});
