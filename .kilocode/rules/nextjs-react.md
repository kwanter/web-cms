# Next.js / React Project Rules

**Description**: Project-specific rules for a Next.js + React frontend (and possibly API routes). Always use MCP for docs and navigation.

---

## 1. Project context

- This project is built with Next.js and React.
- Prefer modern React with function components and hooks.
- When TypeScript files exist, default to TypeScript for new code unless the project is clearly JavaScript-only.

---

## 2. MCP usage in this project

- Always use MCP tools when helpful:
  - **Context7** for React, Next.js, and JS/TS docs, APIs, and best practices.
  - **jcodemunch** to understand app structure (pages/app directory, components, hooks, utils) and find relevant modules.
  - **Serena** for symbol navigation, finding usages, safe renames, and multi-file component refactors.
- Before:
  - changing routing structure,
  - modifying shared components/layouts,
  - or refactoring cross-cutting hooks/utilities,
  first inspect the project with jcodemunch and Serena.
- Do not touch backend services / separate repos via MCP unless the prompt explicitly refers to them.

---

## 3. Routing & structure

- For **App Router** projects (`app/` directory):
  - Prefer Server Components by default, mark Client Components only when needed (state, effects, browser APIs).
  - Keep data fetching in server components or route handlers when possible.
- For **Pages Router** projects (`pages/` directory):
  - Follow conventional Next.js file-based routing.
  - Use API routes for backend logic that belongs inside this project.
- Keep layout and shared components in dedicated folders (for example: `components/`, `layouts/`, `hooks/`, `lib/`).

---

## 4. Components & state

- Keep components small and focused; avoid “god components”.
- Use controlled components for significant forms and centralize validation where it makes sense.
- Prefer React context or lightweight state libraries only when props drilling becomes a real problem.
- Be mindful of re-renders and avoid unnecessary `useEffect`; use memoization only when it clearly helps.

---

## 5. TypeScript & linting

- When working in TS files:
  - Avoid `any` unless absolutely necessary and documented.
  - Type component props and exported functions explicitly.
- Respect existing ESLint/Prettier configuration; follow the repository’s formatting and lint rules.
- If changes might break formatting/lint rules, mention that the developer should run `npm run lint` or equivalent.

---

## 6. Data fetching, security, and env

- Keep secrets and backend-only logic on the server:
  - Never expose environment variables directly in client-side code.
  - Use Next.js environment variable conventions (`NEXT_PUBLIC_` only for safe, public values).
- When integrating APIs:
  - Use fetch/HTTP clients in server code when possible for security.
  - Validate input and handle errors explicitly in API routes or route handlers.
- Do not read or modify `.env` files from this project; use descriptive placeholders instead.

---

## 7. Testing & DX

- When adding important features or fixing bugs, suggest or update tests (Jest/Testing Library/Playwright/Cypress depending on what exists).
- Prefer patterns already used in this codebase (folder structure, naming, testing approach).
- When adding scripts to `package.json`, briefly explain what they do and how to run them.

