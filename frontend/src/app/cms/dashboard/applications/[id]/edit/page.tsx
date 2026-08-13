"use client";

import { useParams } from "next/navigation";

import ApplicationEditor from "@/components/cms/application-editor";

export default function EditApplicationPage() {
  const { id } = useParams<{ id: string }>();
  return <ApplicationEditor applicationId={Number(id)} />;
}
