import {
  categoryRoute,
  formatDate,
  galleryFallbackImages,
  getStringSetting,
  groupHighlightsByCaseType,
  mapApplicationSlide,
  mapCaseChartDatum,
  mapCaseStatItem,
  mapHomepageKetuaGreeting,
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
  HomeScreenData,
  ListItem,
  MediaCard,
  SidebarSlide,
  SippScheduleItem,
  TopicTab,
  VideoCard,
} from "@/lib/cms-types";

/**
 * Survey sidebar widget payload (badge/score cards + external form URL),
 * shared by the home sidebar and the post-detail sidebar.
 *
 * @param homepage - Homepage API response carrying `sidebar.survey_links`
 */
export function mapSurveySidebar(homepage: ApiHomepageResponse | null): {
  items: ListItem[];
  formUrl: string;
} {
  return {
    items: (homepage?.sidebar?.survey_links ?? []).map((survey) => ({
      title: `${survey.survey_type.toUpperCase()} ${survey.score ?? "-"}`,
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
    formUrl: getStringSetting(homepage?.settings, "survey_form_url", ""),
  };
}

/**
 * Maps homepage API response to the Home screen view model.
 *
 * Transforms the raw homepage payload into a structured format for the
 * landing page, including hero section, topic tabs, sidebar slides,
 * case statistics, and integration widgets (RSS, YouTube, SIPP).
 *
 * @param homepage - Homepage API response
 * @returns Home screen data structured for the landing page components
 */
export function mapHomeScreenData(
  homepage: ApiHomepageResponse | null,
  maklumatPosts?: ApiPost[],
): HomeScreenData {
  const settings = homepage?.settings;
  const applicationSlides = (homepage?.hero?.quick_links ?? [])
    .slice(0, 6)
    .map(mapApplicationSlide);

  const latestTopicTabs = [
    mapTopicTab("berita", "Berita", homepage?.latest_topics?.berita),
    mapTopicTab("pengumuman", "Pengumuman", homepage?.latest_topics?.pengumuman),
    mapTopicTab("relaas", "Relaas", homepage?.latest_topics?.relaas),
  ].filter((tab): tab is TopicTab => tab !== null);

  const allHighlights = homepage?.statistics?.highlights ?? [];
  const caseStatisticsHighlights = allHighlights
    .slice(0, 3)
    .map(mapCaseStatItem);
  const caseStatisticsChart = allHighlights
    .slice(0, 6)
    .map(mapCaseChartDatum);
  const caseStatisticGroups = groupHighlightsByCaseType(allHighlights);

  const galleryItems: MediaCard[] = (homepage?.gallery ?? []).slice(0, 4).map((item, index) => ({
    title: item.title,
    image: resolvePublicMedia(
      item.thumbnail_path ?? item.file_path,
      galleryFallbackImages[index % galleryFallbackImages.length],
    ),
    href: "/galeri",
  }));

  const rssItems = (homepage?.integrations?.rss_items ?? [])
    .map((item) => ({
      title: item.title,
      description: item.summary ?? undefined,
      meta: [item.source_name, formatDate(item.published_at)].filter(Boolean).join(" • "),
      href: safeRemoteUrl(item.link_url),
    }))
    .filter((item): item is typeof item & { href: string } => item.href !== null);

  const officeSlides =
    homepage?.sidebar?.office_panels.map((panel, index) =>
      mapSidebarSlide(
        `office-${index}`,
        panel.title,
        panel.meta ? [{ title: panel.meta }] : [],
        panel.description ?? undefined,
      ),
    ) ?? [];

  const surveySidebar = mapSurveySidebar(homepage);
  const surveySlide = mapSidebarSlide(
    "survei",
    "Ringkasan Survei",
    surveySidebar.items,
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
    heroTitle: homepage?.hero?.title ?? "Melayani Transparan, Akuntabel, dan Responsif",
    heroTagline:
      homepage?.hero?.tagline ??
      "Portal publik dan dashboard CMS kini merangkum berita, pengumuman, statistik perkara, dan kontak bantuan.",
    heroImage: resolvePublicMedia(homepage?.hero?.image, "/assets/hero-cleaner.jpg"),
    applicationSlides,
    innovationBanners: (homepage?.sidebar?.innovation_banners ?? []).map(mapApplicationSlide),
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
    latestTopicTabs,
    caseStatisticsHighlights,
    caseStatisticsChart,
    caseStatisticGroups,
    galleryItems,
    rssItems,
    youtubeItems: (homepage?.integrations?.youtube_items ?? []).map((item, index): VideoCard => ({
      title: item.title,
      image: resolvePublicMedia(item.thumbnail_url, galleryFallbackImages[index % galleryFallbackImages.length]),
      // AUD-36: never fall back to the raw value — a dropped URL becomes an
      // inert href / empty iframe instead of a javascript: sink.
      href: safeRemoteUrl(item.watch_url) ?? "",
      embedUrl: safeRemoteUrl(item.embed_url, { embed: true }) ?? "about:blank",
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
    achievementItems: (homepage?.sidebar?.achievements ?? []).map((post) =>
      mapPostListItem(post, categoryRoute(post.type_category)),
    ),
    pengumumanItems: ucapanSlide?.items ?? [],
    surveyItems: surveySlide?.items ?? [],
    surveyFormUrl: surveySidebar.formUrl,
    settings: settings ?? {},
    maklumatCards: mapHomepageMaklumatCards(settings, maklumatPosts),
    ketuaGreeting: mapHomepageKetuaGreeting(settings),
  };
}
