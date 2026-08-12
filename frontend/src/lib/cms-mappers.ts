/**
 * cms-mappers.ts is now a thin barrel.
 *
 * The implementation has been split into domain files under `./cms-mappers/`.
 * This file re-exports the full public surface so every existing
 * `import { ... } from "@/lib/cms-mappers"` keeps working unchanged.
 */
export * from "./cms-mappers/index";
