"use client";

import Image from "next/image";
import Link from "next/link";

import { useRotatingIndex } from "@/components/use-rotating-index";

import type { PersonnelProfile } from "@/lib/cms-types";

const LEGACY_PROFILE_LINKS = [
  {
    href: "/halaman/profil-role-model",
    title: "Profil Role Model",
    description: "Keteladanan perilaku dan integritas pegawai",
  },
  {
    href: "/halaman/profil-agen-perubahan",
    title: "Profil Agen Perubahan",
    description: "Pelopor pembaruan dan budaya kerja berprestasi",
  },
];

export function PersonnelProfilesWidget({ profiles }: { profiles: PersonnelProfile[] }) {
  const role = profiles.find(profile => profile.category === "role_model");
  const agents = profiles.filter(profile => profile.category === "change_agent");
  // Manual rotation avoids moving a name/photo while someone is reading it.
  const { activeIndex, goNext, goPrevious } = useRotatingIndex(agents.length);
  const agent = agents[activeIndex];
  if (!role && !agent) {
    return (
      <div className="role-model-widget">
        <h2 className="role-model-widget__title">Role Model &amp; Agen Perubahan</h2>
        <nav aria-label="Profil pegawai">
          <ul className="personnel-profile-legacy-links">
            {LEGACY_PROFILE_LINKS.map((profile) => (
              <li key={profile.href}>
                <Link href={profile.href} className="personnel-profile-card">
                  <strong className="personnel-profile-card__name">{profile.title}</strong>
                  <span>{profile.description}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    );
  }

  function card(profile: PersonnelProfile, title: string) {
    return <section key={profile.id}>
      <h3 className="personnel-profile-card__category">{title}</h3>
      <Link href={profile.href} className="personnel-profile-card">
        {profile.photo_url && <Image src={profile.photo_url} alt={profile.name} width={280} height={350} unoptimized className="personnel-profile-card__photo" />}
        <strong className="personnel-profile-card__name">{profile.name}</strong>
        <span>{profile.position}</span>
        <span>Periode {profile.period}</span>
      </Link>
    </section>;
  }
  return <div className="role-model-widget">
    <h2 className="role-model-widget__title">Role Model &amp; Agen Perubahan</h2>
    {role && card(role, "Role Model")}
    {agent && <div aria-live="polite">
      {card(agent, "Agen Perubahan")}
      {agents.length > 1 && <div className="personnel-profile-controls">
        <button type="button" onClick={goPrevious} aria-label="Agen perubahan sebelumnya">Sebelumnya</button>
        <span>{activeIndex + 1} / {agents.length}</span>
        <button type="button" onClick={goNext} aria-label="Agen perubahan berikutnya">Berikutnya</button>
      </div>}
    </div>}
  </div>;
}
