import { resolve } from 'node:path';

// Two pages: the Depot (index.html) and the war (war.html).
// './' keeps every address relative, so the game works from a subfolder like tommi.ink/<name>/
export default { base: './', build: { chunkSizeWarningLimit: 1500, rollupOptions: { input: { depot: resolve(import.meta.dirname, 'index.html'), war: resolve(import.meta.dirname, 'war.html') } } } };
