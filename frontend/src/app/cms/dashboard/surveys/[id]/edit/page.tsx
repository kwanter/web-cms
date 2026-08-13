"use client";

import { useParams } from "next/navigation";

import SurveyEditor from "@/components/cms/survey-editor";

export default function EditSurveyPage() {
  const { id } = useParams<{ id: string }>();
  return <SurveyEditor surveyId={Number(id)} />;
}
