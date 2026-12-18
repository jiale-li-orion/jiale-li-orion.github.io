import tseslint from "typescript-eslint";
export default [
  {
    ignores: [
      "node_modules/**",
      "content/**",
      "dist/**",
      "docs/**",
      ".local/**",
      ".astro/**",
    ],
  },
  ...tseslint.configs.recommended.map((rule) => ({
    ...rule,
    files: ["**/*.ts"],
  })),
  {
    files: ["**/*.ts"],
    rules: {
      "@typescript-eslint/no-non-null-assertion": "error",
      "@typescript-eslint/consistent-type-imports": "error",
    },
  },
  {
    files: ["**/*.{mjs,js,ts}"],
    rules: {
      "no-debugger": "error",
      "no-dupe-keys": "error",
      "no-unreachable": "error",
      "no-constant-condition": "error",
      "no-empty": ["error", { allowEmptyCatch: true }],
    },
  },
];
