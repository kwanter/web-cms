import { createHash, timingSafeEqual } from "node:crypto";

import { revalidatePath, revalidateTag } from "next/cache";

import { PUBLIC_READ_TAG } from "@/lib/cms-cache";

export const dynamic = "force-dynamic";

/**
 * Constant-time compare. Both sides are hashed first so the comparison length
 * is fixed and the configured secret's length cannot be inferred from timing.
 */
function matchesSecret(provided: string, expected: string): boolean {
  const a = createHash("sha256").update(provided).digest();
  const b = createHash("sha256").update(expected).digest();

  return timingSafeEqual(a, b);
}

/**
 * Called by the Laravel backend after a content write, once the Cloudflare edge
 * copy has been purged. Clears the Next data cache (tag) and the ISR route
 * cache so a publish is visible on the next request instead of the next
 * revalidate window.
 */
export async function POST(request: Request): Promise<Response> {
  const expected = process.env.FRONTEND_REVALIDATE_SECRET ?? "";
  const provided = request.headers.get("x-revalidate-secret") ?? "";

  if (expected === "" || provided === "" || !matchesSecret(provided, expected)) {
    return Response.json({ ok: false }, { status: 401 });
  }

  // Next 16 requires a cacheLife profile; expire 0 means "refetch on the next
  // read", which is what a publish needs.
  revalidateTag(PUBLIC_READ_TAG, { expire: 0 });
  revalidatePath("/", "layout");

  return Response.json({ ok: true });
}
