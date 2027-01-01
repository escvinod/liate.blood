import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import devServer from '@hono/vite-dev-server';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    devServer({
      entry: 'server/index.ts',
      exclude: [
        /^\/(src|node_modules|@vite|@fs|@id|favicon\.svg).*$/,
        /^(?!\/api).*$/,
      ],
    }),
  ],
  server: {
    port: 7072,
    host: true,
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
  },
});
