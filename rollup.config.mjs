import { fileURLToPath } from 'node:url';

const NATIVE_SURFACE = '@capgo/capacitor-native-surface';

// Script-tag users only load Capacitor and this file, so the browser bundle must contain native-surface.
const bundleNativeSurface = {
  name: 'bundle-native-surface',
  resolveId(source) {
    return source === NATIVE_SURFACE ? fileURLToPath(import.meta.resolve(`${NATIVE_SURFACE}/dist/esm/index.js`)) : null;
  },
};

export default [
  {
    input: 'dist/esm/index.js',
    output: {
      file: 'dist/plugin.js',
      format: 'iife',
      name: 'capacitorDatePicker',
      globals: {
        '@capacitor/core': 'capacitorExports',
      },
      sourcemap: true,
      inlineDynamicImports: true,
    },
    external: ['@capacitor/core'],
    plugins: [bundleNativeSurface],
  },
  {
    input: 'dist/esm/index.js',
    output: {
      file: 'dist/plugin.cjs.js',
      format: 'cjs',
      sourcemap: true,
      inlineDynamicImports: true,
    },
    external: ['@capacitor/core', NATIVE_SURFACE],
  },
];
