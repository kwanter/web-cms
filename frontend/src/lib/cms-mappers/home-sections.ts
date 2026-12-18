import { toPrivacyEnhancedYoutubeEmbed, youtubePlayerUrl } from "@/lib/embed-hosts";

import {
  categoryRoute,
  formatDate,
  galleryFallbackImages,
  getStringSetting,
  groupHighlightsByCaseType,
  mapApplicationSlide,
  mapCaseChartDatum,
  mapCaseStatItem,
  mapHomepageMaklumatCards,
  mapPostListItem,
  mapSidebarSlide,
  mapTopicTab,
  resolvePublicMedia,
  safeRemoteUrl,
} from "./shared";


import type {
  ApiHomepageResponse,
  ApiPost,
  ApiSippSchedule,
  ChartDatum,
  GroupedStats,
  ListItem,
  MaklumatCard,
  HomepageVideo,
  PersonnelProfile,
  QuickLink,
  SidebarSlide,
  SippScheduleItem,
  StatItem,
  TopicTab,
  VideoCard,
} from "@/lib/cms-types";

/**
 * Section mappers for the homepage payload. Each section (CONTEXT.md
 * "Homepage payload") maps its slice of ApiHomepageResponse independently;
 * `mapHomeScreenData` (./home) composes them. The wire shape is unchanged —
 * these are the same fragments the god-mapper produced, now testable alone.
 */

// ── Hero ────────────────────────────────────────────────────

export type HeroSection = {
  heroTitle: string;
  heroTagline: string;
  heroImage: string;
  applicationSlides: QuickLink[];
  innovationBanners: QuickLink[];
};

export type HeroSectionOptions = {
  /**
   * View-only display cap for configured quick links. Default 6 preserves
   * the legacy spotlight-carousel contract; "all" maps every configured
   * link for the SK-127 service grid (home screen + detail frame).
   */
  applicationSlideLimit?: number | "all";
};

export function mapHeroSection(
  homepage: ApiHomepageResponse | null,
  options: HeroSectionOptions = {},
): HeroSection {
  const quickLinks = homepage?.hero?.quick_links ?? [];
  const applicationSlides = (
    options.applicationSlideLimit === "all"
      ? quickLinks
      : quickLinks.slice(0, options.applicationSlideLimit ?? 6)
  ).map(mapApplicationSlide);

  return {
    heroTitle: homepage?.hero?.title ?? "Melayani Transparan, Akuntabel, dan Responsif",
    heroTagline:
      homepage?.hero?.tagline ??
      "Portal publik dan dashboard CMS kini merangkum berita, pengumuman, statistik perkara, dan kontak bantuan.",
    heroImage: resolvePublicMedia(homepage?.hero?.image, "/assets/hero-cleaner.jpg"),
    applicationSlides,
    innovationBanners: (homepage?.sidebar?.innovation_banners ?? []).map(mapApplicationSlide),
  };
}

// ── Topic Tabs ──────────────────────────────────────────────

export type TopicTabsSection = {
  latestTopicTabs: TopicTab[];
};

export function mapTopicTabsSection(homepage: ApiHomepageResponse | null): TopicTabsSection {
  return {
    latestTopicTabs: [
      mapTopicTab("berita", "Berita", homepage?.latest_topics?.berita),
      mapTopicTab("kegiatan", "Kegiatan", homepage?.latest_topics?.kegiatan),
      mapTopicTab("pengumuman", "Pengumuman", homepage?.latest_topics?.pengumuman),
      mapTopicTab("relaas", "Relaas", homepage?.latest_topics?.relaas),
      mapTopicTab("artikel", "Artikel", homepage?.latest_topics?.artikel),
    ].filter((tab): tab is TopicTab => tab !== null),
  };
}

// ── Statistics ──────────────────────────────────────────────

export type StatisticsSection = {
  caseStatisticsHighlights: StatItem[];
  caseStatisticsChart: ChartDatum[];
  caseStatisticGroups: GroupedStats;
};

export function mapStatisticsSection(homepage: ApiHomepageResponse | null): StatisticsSection {
  const highlights = homepage?.statistics?.highlights ?? [];

  return {
    caseStatisticsHighlights: highlights.slice(0, 3).map(mapCaseStatItem),
    caseStatisticsChart: highlights.slice(0, 6).map(mapCaseChartDatum),
    caseStatisticGroups: groupHighlightsByCaseType(highlights),
  };
}

// ── Gallery ─────────────────────────────────────────────────

export type GallerySection = {
  galleryItems: HomepageVideo[];
};

export function mapGallerySection(homepage: ApiHomepageResponse | null): GallerySection {
  const galleryItems: HomepageVideo[] = [];
  for (const item of homepage?.gallery ?? []) {
    const category = item.video_category;
    if (!category) continue;
    if (item.media_type === "youtube_embed") {
      const src = youtubePlayerUrl(item.embed_url);
      if (src) galleryItems.push({ category, type: item.media_type, src });
    } else if (item.media_type === "video_upload") {
      const path = safeRemoteUrl(item.file_url?.trim() || item.file_path, { allowRelative: true });
      const src = resolvePublicMedia(path, "");
      const poster = resolvePublicMedia(item.thumbnail_path, "") || undefined;
      if (src) galleryItems.push({ category, type: item.media_type, src, poster });
    }
  }
  return { galleryItems };
}

// ── Integrations ────────────────────────────────────────────

export type IntegrationsSection = {
  rssItems: ListItem[];
  youtubeItems: VideoCard[];
  scheduleItems: SippScheduleItem[];
};

export function mapIntegrationsSection(homepage: ApiHomepageResponse | null): IntegrationsSection {
  return {
    rssItems: (homepage?.integrations?.rss_items ?? [])
      .map((item) => ({
        title: item.title,
        meta: [item.source_name, formatDate(item.published_at)].filter(Boolean).join(" • "),
        href: safeRemoteUrl(item.link_url),
      }))
      .filter((item): item is typeof item & { href: string } => item.href !== null),
    youtubeItems: (homepage?.integrations?.youtube_items ?? []).map((item, index): VideoCard => ({
      title: item.title,
      image: resolvePublicMedia(item.thumbnail_url, galleryFallbackImages[index % galleryFallbackImages.length]),
      // AUD-36: never fall back to the raw value — a dropped URL becomes an
      // inert href / empty iframe instead of a javascript: sink.
      href: safeRemoteUrl(item.watch_url) ?? "",
      embedUrl: toPrivacyEnhancedYoutubeEmbed(safeRemoteUrl(item.embed_url, { embed: true }) ?? undefined) ?? "about:blank",
      description: item.summary ?? undefined,
      meta: formatDate(item.published_at),
    })),
    scheduleItems: (homepage?.integrations?.sipp_items ?? [])
      .slice()
      .sort((a, b) => (a.hearing_date ?? "") < (b.hearing_date ?? "") ? 1 : -1)
      .map((item: ApiSippSchedule): SippScheduleItem => ({
        case_number: item.case_number,
        agenda: item.agenda ?? "-",
        hearing_date: item.hearing_date ?? "",
        hearing_time: item.hearing_time ?? null,
        courtroom: item.courtroom ?? null,
        parties_summary: item.parties_summary ?? null,
      })),
  };
}

// ── Surveys ─────────────────────────────────────────────────

export type SurveysSection = {
  items: ListItem[];
  formUrl: string;
};

/**
 * Survey sidebar payload (badge/score cards + external form URL),
 * shared by the home Sidebar and the post-detail sidebar.
 */
export function mapSurveySidebar(homepage: ApiHomepageResponse | null): SurveysSection {
  return {
    items: (homepage?.sidebar?.survey_links ?? []).map((survey) => ({
      title: `${survey.survey_type.toUpperCase()} ${survey.score ?? "-"}`,
      // Per-survey summary from the admin editor; renders under the score
      // badge. Only surfaces when the operator has written a real summary.
      description: survey.summary ?? undefined,
      meta: survey.period,
      href: safeRemoteUrl(survey.link_detail, { allowRelative: true }) ?? "/survei",
      scoreMax:
        survey.max_score === null
          ? null
          : Number(survey.max_score) || null,
      respondents:
        survey.respondents_total === null &&
        survey.respondents_male === null &&
        survey.respondents_female === null &&
        survey.edu_tidak_sekolah === null &&
        survey.edu_sd === null &&
        survey.edu_smp === null &&
        survey.edu_sma_smk === null &&
        survey.edu_d1 === null &&
        survey.edu_d2 === null &&
        survey.edu_d3 === null &&
        survey.edu_d4 === null &&
        survey.edu_s1 === null &&
        survey.edu_s2 === null &&
        survey.edu_s3 === null
          ? null
          : {
              total: survey.respondents_total,
              male: survey.respondents_male,
              female: survey.respondents_female,
              education: {
                tidak_sekolah: survey.edu_tidak_sekolah ?? 0,
                sd: survey.edu_sd ?? 0,
                smp: survey.edu_smp ?? 0,
                sma_smk: survey.edu_sma_smk ?? 0,
                d1: survey.edu_d1 ?? 0,
                d2: survey.edu_d2 ?? 0,
                d3: survey.edu_d3 ?? 0,
                d4: survey.edu_d4 ?? 0,
                s1: survey.edu_s1 ?? 0,
                s2: survey.edu_s2 ?? 0,
                s3: survey.edu_s3 ?? 0,
              },
            },
    })),
    formUrl: safeRemoteUrl(getStringSetting(homepage?.settings, "survey_form_url", "").trim(), { allowRelative: true }) ?? "",
  };
}

// ── Sidebar ─────────────────────────────────────────────────

export type SidebarSection = {
  personnelProfiles: PersonnelProfile[];
  sidebarSlides: SidebarSlide[];
  achievementItems: ListItem[];
  pengumumanItems: ListItem[];
  surveyItems: ListItem[];
};

export function mapSidebarSection(
  homepage: ApiHomepageResponse | null,
  settings: ApiHomepageResponse["settings"] | undefined,
  surveys: SurveysSection,
): SidebarSection {
  const officeSlides =
    homepage?.sidebar?.office_panels.map((panel, index) =>
      mapSidebarSlide(
        `office-${index}`,
        panel.title,
        panel.meta ? [{ title: panel.meta }] : [],
        panel.description ?? undefined,
      ),
    ) ?? [];

  const surveySlide = mapSidebarSlide(
    "survei",
    "Ringkasan Survei",
    surveys.items,
    "Indikator mutu layanan dan integritas terbaru dari CMS.",
  );

  const ucapanSlide = mapSidebarSlide(
    "ucapan",
    "Ucapan",
    (homepage?.sidebar?.ucapan ?? []).map((post) =>
      mapPostListItem(post, categoryRoute(post.type_category)),
    ),
    "Ucapan dan perayaan dari Pengadilan Negeri.",
  );

  const achievementSlide = mapSidebarSlide(
    "prestasi",
    "Prestasi & Sertifikat",
    (homepage?.sidebar?.achievements ?? []).map((post) =>
      mapPostListItem(post, categoryRoute(post.type_category)),
    ),
    "Sorotan pencapaian dan dokumentasi kelembagaan.",
  );

  const sidebarSlides = [
    ...officeSlides.filter((slide): slide is SidebarSlide => slide !== null),
    surveySlide,
    ucapanSlide,
    achievementSlide,
  ].filter((slide): slide is SidebarSlide => slide !== null);

  return {
    personnelProfiles: (homepage?.sidebar?.personnel_profiles ?? []).map((profile) => ({
      ...profile,
      photo_url: resolvePublicMedia(profile.photo_url, ""),
      href:
        profile.category === "role_model"
          ? "/halaman/profil-role-model"
          : "/halaman/profil-agen-perubahan",
    })),
    sidebarSlides:
      sidebarSlides.length > 0
        ? sidebarSlides
        : [
            {
              id: "fallback-office",
              title: "Jam Pelayanan",
              description:
                getStringSetting(settings, "office_hours_text") ||
                getStringSetting(settings, "service_hours", "08.00 - 16.00 WITA"),
              items: [],
            },
          ],
    achievementItems: (homepage?.sidebar?.achievements ?? []).map((post) =>
      mapPostListItem(post, categoryRoute(post.type_category)),
    ),
    pengumumanItems: ucapanSlide?.items ?? [],
    surveyItems: surveys.items,
  };
}

// ── Maklumat Cards ──────────────────────────────────────────

export type MaklumatSection = {
  maklumatCards: MaklumatCard[];
};

export function mapMaklumatSection(
  settings: ApiHomepageResponse["settings"] | undefined,
  maklumatPosts?: ApiPost[],
): MaklumatSection {
  return {
    maklumatCards: mapHomepageMaklumatCards(settings, maklumatPosts),
  };
}
