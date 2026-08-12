/**
 * cms-admin-client.ts is now a thin barrel.
 *
 * The implementation has been split into domain files under `./cms-admin/`.
 * This file re-exports the full public surface so every existing
 * `import { ... } from "@/lib/cms-admin-client"` keeps working unchanged.
 */
export * from "./cms-admin/index";
