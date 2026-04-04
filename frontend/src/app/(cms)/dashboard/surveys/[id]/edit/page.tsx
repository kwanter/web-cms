"use client";

import { use } from "react";

import SurveyEditor from "@/components/cms/survey-editor";

export default function EditSurveyPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  return <SurveyEditor surveyId={Number(id)} />;
}
