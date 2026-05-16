"use client";

import { use } from "react";

import PostEditor from "@/components/cms/post-editor";

export default function EditClassicPostPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <PostEditor postId={Number(id)} />;
}
