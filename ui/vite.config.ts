import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The page is written by the host (AdministrationPage.cs), not by Vite: the build has a script for entry, no
// index.html, and the manifest tells the host what the page loads.
export default defineConfig({
  plugins: [react()],
  // Relative: the files load one another wherever the host is mounted.
  base: './',
  build: {
    outDir: '../src/Stellaegis.Administration/wwwroot',
    emptyOutDir: true,
    manifest: 'manifest.json',
    // The licenses of what is compiled in travel with it.
    license: { fileName: 'licenses.md' },
    rolldownOptions: { input: ['src/main.tsx', 'src/silentCallback.ts'] },
  },
});
