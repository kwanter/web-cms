"use client";

import { useParams } from "next/navigation";

import StatisticEditor from "@/components/cms/statistic-editor";

export default function EditStatisticPage() {
  const { id } = useParams<{ id: string }>();
  return <StatisticEditor statisticId={Number(id)} />;
}
