import config from '@md/config/eslint';

// assets/ holds the released renderer and audit (browser scripts, byte for byte, checked by sha256);
// src/browser/generated/ is made from them by scripts/gen-browser.mjs. Neither is edited here.
export default [{ ignores: ['assets/**', 'src/browser/generated/**'] }, ...config];
