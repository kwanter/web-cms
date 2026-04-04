"use client";

import { use } from "react";

import ApplicationEditor from "@/components/cms/application-editor";

export default function EditApplicationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return <ApplicationEditor applicationId={Number(id)} />;
}
