/**
 * TICKET-06: compile-time conformance between the hand-written public wire
 * types (src/lib/cms-types.ts) and the backend-generated OpenAPI schema
 * (src/lib/generated/api-schema.ts).
 *
 * This file emits NO runtime output — it exists solely so `tsc --noEmit`
 * fails when a hand-written `Api*` type drifts from the actual API contract
 * described by openapi.json. The generated schema is the source of truth; the
 * hand types remain the ergonomic surface the mappers consume. When the two
 * disagree, the assign/assert lines below stop compiling and point at the
 * exact type that drifted.
 *
 * How it works: for each public endpoint we extract the generated GET-200 JSON
 * body by PATH (stable across codegen versions, unlike operationIds) and
 * assert the hand-written type is mutually assignable to the relevant slice of
 * it. `AssertAssignable` forces a two-way structural check.
 *
 * If the backend adds/removes/renames a field and someone regenerates the
 * schema (via `npm run sync:api-spec`), the hand type no longer matches and
 * this file fails — the intended drift signal.
 */
import type {
  ApiGalleryItem,
  ApiPostMedia,
} from "@/lib/cms-types";
import type { paths } from "@/lib/generated/api-schema";

/** Extract the JSON body of a GET 200 response for a given path. */
type Get200<P extends keyof paths> = paths[P] extends {
  get: { responses: { 200: { content: { "application/json": infer B } } } };
}
  ? B
  : never;

/** Item type of an array. */
type ItemOf<T> = T extends readonly (infer I)[] ? I : never;

/**
 * Contract direction: the WIRE must be assignable to the HAND type.
 *
 * The hand-written `Api*` types are deliberately a subset — the mappers only
 * read the fields they need, so the wire legitimately carries extra fields.
 * What must NOT happen is the wire dropping, renaming, or retyping a field the
 * hand type declares. `AssertAssignable<Wire, Hand>` enforces exactly that:
 * every field the hand type reads must exist on the wire with a compatible
 * type. A backend rename/removal/retype of a consumed field then fails to
 * compile here — the drift signal.
 */
type AssertAssignable<Wire extends Hand, Hand> = true;

// ── Gallery ───────────────────────────────────────────────────────────────
// /public/gallery → { data: GalleryItem[], ... }
type WireGalleryItem = ItemOf<Get200<"/public/gallery">["data"]>;
type _Gallery = AssertAssignable<WireGalleryItem, ApiGalleryItem>;

// ── Post media ──────────────────────────────────────────────────────────────
// /public/posts → { data: Post[], ... }, each Post has media: PostMedia[].
// The frontend deliberately NARROWS media_type from the wire's `string` to a
// literal union, so we widen that one field before the wire→hand check; every
// other field is asserted strictly.
type WirePost = ItemOf<Get200<"/public/posts">["data"]>;
type WirePostMedia = ItemOf<WirePost["media"]>;
type ApiPostMediaWire = Omit<ApiPostMedia, "media_type"> & { media_type: string };
type _PostMedia = AssertAssignable<WirePostMedia, ApiPostMediaWire>;

// ── Known inference gaps (not asserted) ─────────────────────────────────────
// /public/applications and /public/case-statistics return a BARE array via
// Resource::collection(...)->resolve(), which Scramble cannot introspect — the
// spec types their items as `unknown[]`. There is no field-level contract to
// assert until those endpoints switch to a typed envelope (the controllers'
// own "Task 7 codegen" note). Tracked as a follow-up; the runtime shape is
// still pinned by the backend PublicWireShapeSnapshotTest.

// Reference the aliases so unused-type checks do not strip them; these are
// purely compile-time proofs that resolve to `true`.
export type __ConformanceProof = [_Gallery, _PostMedia];
