import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    dedupe: [
      'three',
      'react',
      'react-dom',
      '@react-three/fiber',
      '@react-three/drei',
      '@dimforge/rapier3d-compat',
    ],
  },
  optimizeDeps: {
    include: [
      '@react-three/rapier > three-stdlib',
      '@react-three/rapier > suspend-react',
    ],
    exclude: ['@react-three/rapier', '@dimforge/rapier3d-compat'],
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes('node_modules/three') ||
            id.includes('node_modules/@react-three') ||
            id.includes('node_modules/@dimforge')
          ) {
            return 'vendor-3d';
          }
          return undefined;
        },
      },
    },
  },
});
