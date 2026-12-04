import {defineConfig} from 'vite';

// В dev-режиме Vite проксирует /api на Node-сервер рейтинга (см. server.mjs).
export default defineConfig({
  server: {
    proxy: {
      '/api': 'http://localhost:3000'
    }
  }
});
