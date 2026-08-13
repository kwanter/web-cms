"use client";

import { useCallback, useState } from "react";

import {
  getCollectionMedia,
  removeFileFromCollection,
} from "@/lib/cms-admin-client";

import type {
  AdminMediaFile,
  AdminPaginatedResponse,
} from "@/lib/cms-admin-types";

export function useCollectionMedia(
  collectionId: number,
  initialMedia: AdminPaginatedResponse<AdminMediaFile> | null,
) {
  const [mediaResultState, setMediaResultState] =
    useState<AdminPaginatedResponse<AdminMediaFile> | null>(null);
  const [currentPage, setCurrentPage] = useState(1);

  const mediaResult = mediaResultState ?? initialMedia;

  const fetchMedia = useCallback(
    (page: number) => {
      getCollectionMedia(collectionId, { page, per_page: 24 }).then(
        (result) => {
          setMediaResultState(result);
          setCurrentPage(page);
        },
      );
    },
    [collectionId],
  );

  const removeMedia = useCallback(
    async (mediaId: number) => {
      await removeFileFromCollection(collectionId, mediaId);
      fetchMedia(currentPage);
    },
    [collectionId, currentPage, fetchMedia],
  );

  return { mediaResult, currentPage, fetchMedia, removeMedia };
}
