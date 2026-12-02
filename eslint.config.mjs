import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Static launch RSVP page and its Apps Script backend (not part of the Next app).
    "public/confirma-prezenta/**",
    "apps-script/**",
    // Vendored, minified third-party libraries of the static photo gallery.
    "public/poze/assets/**",
  ]),
]);

export default eslintConfig;
