"use client";

import { useCallback, useEffect, useRef } from "react";

export interface ObjectUrlPool {
  /**
   * Mint a display-only URL for `source`. Returns `null` once the owner has
   * unmounted, so a late async completion (a video poster capture or an upload
   * resolving after close) cannot mint a URL nobody is left to revoke.
   */
  create: (source: Blob) => string | null;
  /** Release one URL this pool minted. No-op for server URLs and for its own dead URLs. */
  revoke: (url: string | null | undefined) => void;
  /** Release every live URL this pool minted. */
  revokeAll: () => void;
}

/**
 * Owner-scoped lifetime for `URL.createObjectURL` display previews.
 *
 * Living in the pool — instead of in component state — is what makes the
 * "only revoke what we minted" rule mechanical: callers stop guessing with
 * `url.startsWith("blob:")`, and a server URL passed to `revoke` is a no-op
 * rather than a bogus revoke. Blob URLs here are for `<img>`/`<video>`/`<a>`
 * display only: this app's CSP `connect-src` never allows `blob:`, so bytes
 * must never be fetched from one.
 */
export function useObjectUrlPool(): ObjectUrlPool {
  const urlsRef = useRef<Set<string>>(new Set());
  const disposedRef = useRef(false);

  const revoke = useCallback((url: string | null | undefined) => {
    if (!url || !urlsRef.current.has(url)) return;
    urlsRef.current.delete(url);
    URL.revokeObjectURL(url);
  }, []);

  const revokeAll = useCallback(() => {
    urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    urlsRef.current.clear();
  }, []);

  const create = useCallback((source: Blob): string | null => {
    if (disposedRef.current) return null;
    const url = URL.createObjectURL(source);
    urlsRef.current.add(url);
    return url;
  }, []);

  useEffect(() => {
    // Re-arm first: StrictMode's mount → unmount → mount cycle would otherwise
    // leave the pool permanently disposed.
    disposedRef.current = false;
    return () => {
      disposedRef.current = true;
      revokeAll();
    };
  }, [revokeAll]);

  return { create, revoke, revokeAll };
}
