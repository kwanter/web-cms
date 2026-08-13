"use client";

import { useAdminResource } from "@/hooks/use-admin-resource";
import { getWordPressImportStatus } from "@/lib/cms-admin-client";

import type { WordPressImportStatusResponse } from "@/lib/cms-admin-types";

export function useWordPressImport(onDefaultBaseUrl?: (url: string) => void) {
  const { data, loading, error, refresh } = useAdminResource<WordPressImportStatusResponse>(
    async () => {
      const data = await getWordPressImportStatus();
      onDefaultBaseUrl?.(data.default_base_url);
      return data;
    },
    [onDefaultBaseUrl],
  );

  return { status: data, loading, error, refresh };
}
