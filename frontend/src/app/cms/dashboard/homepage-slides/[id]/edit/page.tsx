"use client";

import { useParams } from "next/navigation";

import HomepageSlideEditor from "@/components/cms/homepage-slide-editor";

export default function EditHomepageSlidePage() {
  const { id } = useParams<{ id: string }>();
  const slideId = Number(id);
  if (!Number.isSafeInteger(slideId) || slideId < 1)
    return <p role="alert">ID slide tidak valid.</p>;
  // key remounts the editor when the route id changes, so a stale record and
  // its dirty guard never leak into the next slide.
  return <HomepageSlideEditor key={slideId} slideId={slideId} />;
}
