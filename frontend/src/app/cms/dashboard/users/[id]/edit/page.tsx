"use client";

import { useParams } from "next/navigation";

import UserEditor from "@/components/cms/user-editor";

export default function EditUserPage() {
  const { id } = useParams<{ id: string }>();
  return <UserEditor userId={Number(id)} />;
}
