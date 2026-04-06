"use client";

import { use } from "react";

import UserEditor from "@/components/cms/user-editor";

export default function EditUserPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <UserEditor userId={Number(id)} />;
}
