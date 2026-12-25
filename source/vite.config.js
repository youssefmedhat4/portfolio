import { defineConfig } from 'vite';
// index.html lives in the repository root, so only the script is bundled.
export default defineConfig({
  build: {
    outDir: '../assets', emptyOutDir: false, target: 'es2022',
    rollupOptions: { input: 'main.js', output: { entryFileNames: 'app.js' } },
  },
});
