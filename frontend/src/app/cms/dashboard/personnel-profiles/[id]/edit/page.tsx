"use client";

import { useParams } from "next/navigation";

import PersonnelProfileEditor from "@/components/cms/personnel-profile-editor";

export default function EditPersonnelProfilePage() {
  const { id } = useParams<{ id: string }>();
  const profileId = Number(id);
  if (!Number.isSafeInteger(profileId) || profileId < 1) return <p role="alert">ID profil tidak valid.</p>;
  return <PersonnelProfileEditor key={profileId} profileId={profileId} />;
}
