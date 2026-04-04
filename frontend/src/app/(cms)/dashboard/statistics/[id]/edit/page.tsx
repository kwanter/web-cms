"use client";

import { use } from "react";

import StatisticEditor from "@/components/cms/statistic-editor";

export default function EditStatisticPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return <StatisticEditor statisticId={Number(id)} />;
}
