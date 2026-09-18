import nextVitals from "eslint-config-next/core-web-vitals";

/** @type {import('eslint').Linter.Config[]} */
const config = [
  // Generated output — never lint (coverage; the openapi-typescript schema is
  // generated and drift-checked by check:api-types, not hand-edited).
  { ignores: ["coverage/**", "src/lib/generated/api-schema.ts"] },
  ...nextVitals,
  {
    rules: {
      // Enforce import ordering
      "import/order": [
        "error",
        {
          groups: [
            "builtin",
            "external",
            "internal",
            ["parent", "sibling"],
            "index",
            "object",
            "type",
          ],
          "newlines-between": "always",
          alphabetize: {
            order: "asc",
            caseInsensitive: true,
          },
        },
      ],
      "import/no-duplicates": "error",
    },
  },
  {
    // Admin UI renders backend-served media in grids/editors; next/image
    // optimization is unnecessary there (see plan-improvements-2026-08-21,
    // archived). Public components keep the rule active.
    files: ["src/app/cms/**", "src/components/cms/**"],
    rules: { "@next/next/no-img-element": "off" },
  },
];

export default config;
