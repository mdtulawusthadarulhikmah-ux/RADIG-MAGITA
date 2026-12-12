import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

function copyAssetsPlugin() {
  return {
    name: 'copy-src-assets',
    closeBundle() {
      const srcDir = path.resolve(process.cwd(), 'src/assets');
      const destDir = path.resolve(process.cwd(), 'dist/src/assets');
      if (fs.existsSync(srcDir)) {
        fs.mkdirSync(destDir, {recursive: true});
        fs.cpSync(srcDir, destDir, {recursive: true});
      }
    },
  };
}

export default defineConfig(() => {
  return {
    base: './',
    plugins: [react(), tailwindcss(), copyAssetsPlugin()],
    resolve: {
      alias: {
        '@': process.cwd(),
      },
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      hmr: false,
      allowedHosts: true as const,
    },
    preview: {
      port: 3000,
      host: '0.0.0.0',
      allowedHosts: true as const,
    },
  };
});
