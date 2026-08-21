import nextVitals from "eslint-config-next/core-web-vitals";

/** @type {import('eslint').Linter.Config[]} */
const config = [
  // Generated build output — never lint (was the source of 3 phantom
  // "unused eslint-disable" warnings from coverage/*.js).
  { ignores: ["coverage/**"] },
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
