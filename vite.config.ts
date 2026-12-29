import preact from '@preact/preset-vite';
import { defineConfig } from 'vite';

export default defineConfig({
  base: './',
  plugins: [preact()],
  build: { target: 'chrome111', modulePreload: false, assetsInlineLimit: 0 },
});
