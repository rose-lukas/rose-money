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
  ]),
  // AD-1: the Rose Vehicle domain core is pure. Only src/lib/vehicle/db/**
  // (the data adapters) may touch Supabase, Next, React or the clock.
  {
    files: ["src/lib/vehicle/**/*.{ts,tsx}"],
    ignores: ["src/lib/vehicle/db/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["@/lib/supabase", "@/lib/supabase/*"],
              message: "The vehicle core must not import Supabase (AD-1).",
            },
            {
              group: ["next", "next/*"],
              message: "The vehicle core must not import Next.js (AD-1).",
            },
            {
              group: ["react", "react/*", "react-dom", "react-dom/*"],
              message: "The vehicle core must not import React (AD-1).",
            },
            {
              group: ["@/components", "@/components/*"],
              message: "The vehicle core must not import components (AD-1).",
            },
            {
              group: ["@/lib/account", "@/lib/format"],
              message:
                "The vehicle core imports only other core files; use src/lib/vehicle/format.ts (AD-1).",
            },
            {
              group: ["**/db", "**/db/*", "**/db/**"],
              message: "Only routes and db/ itself may import the data adapters (AD-1).",
            },
          ],
        },
      ],
      "no-restricted-syntax": [
        "error",
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: "No `new Date()` in the vehicle core; inject `today` as an argument (AD-1).",
        },
        {
          selector:
            "CallExpression[callee.type='MemberExpression'][callee.object.name='Date'][callee.property.name='now']",
          message: "No `Date.now()` in the vehicle core; inject `today` as an argument (AD-1).",
        },
      ],
    },
  },
]);

export default eslintConfig;
