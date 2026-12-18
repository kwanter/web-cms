export type MenuItem = {
  label: string;
  href: string;
  target?: string;
  children?: MenuItem[];
};

export type QuickLink = {
  title: string;
  href: string;
  image: string;
  backgroundImage?: string;
  icon?: string;
  description?: string;
  badge?: string;
  meta?: string;
  target?: string;
};

export type DetailItem = {
  label: string;
  value: string;
};

export type ListItem = {
  title: string;
  description?: string;
  meta?: string;
  href?: string;
  badge?: string;
  image?: string;
  scoreMax?: number | null;
  respondents?: SurveyRespondents | null;
};

export type StatItem = {
  label: string;
  value: string;
  helper: string;
};

export type HeroPanel = {
  eyebrow?: string;
  title: string;
  description: string;
};

export type MediaCard = {
  title: string;
  image: string;
  href?: string;
  meta?: string;
};

export type VideoCard = {
  title: string;
  image: string;
  href: string;
  embedUrl: string;
  meta?: string;
  description?: string;
};

export type TopicTab = {
  id: string;
  label: string;
  items: ListItem[];
};

export type ChartDatum = {
  label: string;
  value: number;
  helper: string;
};

export type SidebarSlide = {
  id: string;
  title: string;
  description?: string;
  items: ListItem[];
};

export type VisitorStats = {
  total: number;
  today: number;
  week: number;
  month: number;
  year: number;
};

export type AccessibilityView = {
  enabled: boolean;
  defaultFontScale: number;
  defaultContrast: "normal" | "high" | "dark" | "yellow_black";
  defaultMotion: "system" | "reduce";
  features: {
    skipLinks: boolean;
    readingGuide: boolean;
    focusMode: boolean;
    dyslexiaFont: boolean;
  };
};

export type TextToSpeechView = {
  enabled: boolean;
  provider: "browser" | "ninerouter";
  voice: string;
  rate: number;
  pitch: number;
  hoverEnabled: boolean;
  hoverDelayMs: number;
  selectionEnabled: boolean;
  maxChars: number;
  ignoreSelectors: string[];
};

export type SiteSettingsView = {
  title: string;
  formalTitle: string;
  tagline: string;
  phone: string;
  email: string;
  address: string;
  serviceHours: string;
  officeHoursText: string;
  sidebarNotes: string;
  waNumber: string;
  socialLinks: Record<string, string>;
  integrityLogos?: Partial<Record<"WBK" | "WBBM", string>>;
  footerLinks: Record<string, string>;
  footerAphLinks: Record<string, string>;
  footerLayananLinks: Record<string, string>;
  footerContactItems: Record<string, string>;
  footerMapEmbed: string;
  sidebarLinks: Record<string, string>;
  surveyFormUrl: string;
  maklumatAssets: Record<string, string>;
  accessibilityDefaults: Record<string, string>;
  accessibility: AccessibilityView;
  textToSpeech: TextToSpeechView;
  visitorStats: VisitorStats;
  serviceHoursMonThu: string;
  breakHoursMonThu: string;
  serviceHoursFri: string;
  breakHoursFri: string;
  maintenanceEnabled: boolean;
  maintenanceMessage: string | null;
};

export type ChromeViewModel = {
  settings: SiteSettingsView;
  headerMenu: MenuItem[];
  footerMenu: MenuItem[];
};

export type KetuaGreeting = {
  enabled: boolean;
  title: string;
  subtitle: string;
  excerpt: string;
  name: string;
  role: string;
  image: string;
  href: string;
};

export type PersonnelProfile = {
  id: number;
  category: "role_model" | "change_agent";
  name: string;
  position: string;
  period: string;
  photo_url: string;
  href: string;
};

export type HomepageSliderItem = {
  id: number;
  imageUrl: string;
  imageAlt: string;
  title: string;
  description: string;
  buttonLabel: string | null;
  buttonUrl: string | null;
};

export type HomepageSliderSection = {
  autoplay: boolean;
  intervalMs: number;
  items: HomepageSliderItem[];
};

export type HomeScreenData = {
  personnelProfiles?: PersonnelProfile[];
  homepageSlider?: HomepageSliderSection;
  heroTitle: string;
  heroTagline: string;
  heroImage: string;
  applicationSlides: QuickLink[];
  innovationBanners: QuickLink[];
  sidebarSlides: SidebarSlide[];
  latestTopicTabs: TopicTab[];
  caseStatisticsHighlights: StatItem[];
  caseStatisticsChart: ChartDatum[];
  caseStatisticGroups: GroupedStats;
  galleryItems: HomepageVideo[];
  rssItems: ListItem[];
  youtubeItems: VideoCard[];
  scheduleItems: SippScheduleItem[];
  achievementItems: ListItem[];
  pengumumanItems: ListItem[];  // Extracted from sidebarSlides
  surveyItems: ListItem[];  // Extracted from sidebarSlides
  surveyFormUrl: string;
  settings: Record<string, unknown>;
  maklumatCards: MaklumatCard[];
  ketuaGreeting: KetuaGreeting;
};

export type ListingScreenData = {
  breadcrumb: string;
  title: string;
  description?: string;
  featured?: ListItem;
  items: ListItem[];
  current_page?: number;
  last_page?: number;
  basePath?: string;
  /** Route-level display value (e.g. Prestasi footer); supplied by the route, not the mapper. */
  footerTagline?: string | null;
};

export type MediaGalleryItem =
  | { type: "image"; src: string; alt: string }
  | { type: "video_upload"; src: string; alt: string }
  | { type: "video_embed"; embedUrl: string; alt: string }
  | { type: "pdf_viewer"; src: string; alt: string; title?: string };

export type PostDetailScreenData = {
  breadcrumb: string;
  categoryLabel: string;
  /** Structured trail; middle crumb links to the category listing. */
  crumbs: { label: string; href?: string }[];
  title: string;
  description: string;
  metaItems: DetailItem[];
  bodyHtml: string;
  mediaItems: MediaGalleryItem[];
  relatedItems: ListItem[];
  heroImage: string | null;
  /** Sidebar (desktop-only, hidden <1024px): latest posts excl. the current one. */
  sidebarLatestItems: ListItem[];
  sidebarSurveyItems: ListItem[];
  sidebarSurveyFormUrl: string;
  /** Document-level PDF viewer toggle (spec-feature-pdf-viewer-toggle §3.1). */
  pdfViewerEnabled: boolean;
};

export type StaticPageScreenData = {
  variant?: "default" | "ketua";
  breadcrumb: string;
  title: string;
  description: string;
  metaItems: DetailItem[];
  bodyHtml: string;
  /** Document-level PDF viewer toggle (spec-feature-pdf-viewer-toggle §3.1). */
  pdfViewerEnabled: boolean;
  /**
   * Chair portrait + name for the pengantar-ketua variant, sourced from the
   * public site settings (ketua_greeting_*). Null when unconfigured; the
   * screen then falls back to its monogram placeholder.
   */
  ketuaProfile?: KetuaProfile | null;
};

export type KetuaProfile = {
  /** Resolved public portrait URL, or null when no image is configured. */
  image: string | null;
  name: string;
};

export type ApplicationsScreenData = {
  breadcrumb: string;
  title: string;
  description: string;
  items: ListItem[];
};

export type StatisticsScreenData = {
  breadcrumb: string;
  title: string;
  description: string;
  kpis: StatItem[];
  chartPoints: ChartDatum[];
  details: DetailItem[];
  rawStats: ApiCaseStatistic[];
};

export type GalleryItemCard = {
  title: string;
  image: string;
  mediaType: "image" | "video_upload" | "youtube_embed";
  videoSrc?: string;
  href?: string;
  embedUrl?: string | null;
  meta?: string;
};

export type GalleryType = "all" | "photo" | "video";

export type GalleryCounts = { all: number; photo: number; video: number };

export type GalleryScreenData = {
  breadcrumb: string;
  title: string;
  description?: string;
  items: GalleryItemCard[];
  current_page?: number;
  last_page?: number;
  /** Which tab the server rendered. Tabs are links, not client state. */
  activeType: GalleryType;
  /** Whole public collection, from the server — never one page's slice. */
  counts: GalleryCounts;
};

export type SearchScreenData = {
  breadcrumb: string;
  title: string;
  description: string;
  query: string;
  hasQuery: boolean;
  results: ListItem[];
};

export type ScheduleScreenData = {
  breadcrumb: string;
  title: string;
  description: string;
  date: string;
  keyword: string;
  hasFilters: boolean;
  items: SippScheduleItem[];
  pagination: {
    currentPage: number;
    lastPage: number;
    perPage: number;
    total: number;
  } | null;
};

export type SurveyScreenData = {
  breadcrumb: string;
  title: string;
  description: string;
  kpis: StatItem[];
  chartPoints: ChartDatum[];
  details: DetailItem[];
};

export type ContactScreenData = {
  breadcrumb: string;
  title: string;
  description: string;
  details: DetailItem[];
  socialItems: ListItem[];
  mapEmbed: string;
  aphLinks: ListItem[];
};

export type MaklumatAsset = {
  id: "publik" | "informasi";
  title: string;
  badge: string;
  description: string;
  image: string | null;
  href: string | null;
  isConfigured: boolean;
};

export type MaklumatCard = {
  id: number | string;
  title: string;
  image: string;
  href: string;
  description?: string;
  badge?: string;
  cta?: string;
};

export type MaklumatScreenData = {
  breadcrumb: string;
  title: string;
  description: string;
  assets: MaklumatAsset[];
};

// Public author embed (PublicUserResource), pinned by PublicPostContractTest.
export type ApiAuthor = {
  id: number;
  name: string;
};

export type ApiPostMedia = {
  title: string | null;
  file_path: string | null;
  embed_url: string | null;
  caption: string | null;
  alt_text: string | null;
  media_type: "image" | "video_upload" | "video_embed" | "attachment";
  mime_type: string | null;
};

export type ApiPost = {
  id: number;
  title: string;
  slug: string;
  excerpt: string | null;
  content: string | null;
  post_type: "post" | "page";
  type_category: string | null;
  status: "draft" | "scheduled" | "published";
  featured_image_path: string | null;
  video_url: string | null;
  seo_title: string | null;
  seo_description: string | null;
  published_at: string | null;
  author_id: number | null;
  // Optional by wire contract only for deploy skew: current backends always
  // send it (pinned by backend contract tests); older ISR/cached payloads may
  // omit it. Mappers default to true (plan plan-refactor-pdf-viewer-toggle-v1.1 REQ-002).
  pdf_viewer_enabled?: boolean;
  author?: ApiAuthor | null;
  media?: ApiPostMedia[];
  categories?: string[];
  tags?: string[];
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type ApiApplication = {
  name: string;
  slug: string;
  description: string | null;
  url_link: string;
  icon_path: string | null;
  banner_path: string | null;
  category: string;
  location: string;
  is_active: boolean;
};

export type ApiGalleryResponse = ApiPaginatedResponse<ApiGalleryItem> & {
  /** Optional while cached public-gallery responses from the previous wire shape expire. */
  counts?: GalleryCounts;
};

export type VideoCategory = "ptsp" | "zona_integritas";

export type HomepageVideo = {
  category: VideoCategory;
  src: string;
  type: "video_upload" | "youtube_embed";
  poster?: string;
};

export type ApiGalleryItem = {
  video_category?: VideoCategory | null;
  title: string;
  file_path: string | null;
  /** Optional while cached public-gallery responses from the previous wire shape expire. */
  file_url?: string;
  thumbnail_path: string | null;
  embed_url: string | null;
  media_type: string;
};

export type ApiCaseStatistic = {
  id?: number;
  period: string;
  case_type: string;
  classification: string;
  sisa_bulan_lalu: number;
  perkara_masuk: number;
  putus: number;
  minutasi: number;
  belum_minutasi: number;
  sisa: number;
};

export type GroupedStats = {
  keys: string[];
  stats: Record<string, ApiCaseStatistic[]>;
};

export type SurveyRespondents = {
  total: number | null;
  male: number | null;
  female: number | null;
  education: Record<string, number>;
};

export type ApiSurvey = {
  survey_type: string;
  period: string;
  score: number | string | null;
  max_score: number | string | null;
  link_detail: string | null;
  summary: string | null;
  respondents_total: number | null;
  respondents_male: number | null;
  respondents_female: number | null;
  edu_tidak_sekolah: number | null;
  edu_sd: number | null;
  edu_smp: number | null;
  edu_sma_smk: number | null;
  edu_d1: number | null;
  edu_d2: number | null;
  edu_d3: number | null;
  edu_d4: number | null;
  edu_s1: number | null;
  edu_s2: number | null;
  edu_s3: number | null;
};

export type ApiSearchResult = {
  type: string;
  title: string;
  slug: string;
  excerpt: string | null;
};

export type ApiMenu = {
  label: string;
  url: string;
  target?: string;
  children?: ApiMenu[];
};

export type ApiRssItem = {
  title: string;
  link_url: string;
  summary: string | null;
  published_at: string | null;
  source_name: string;
};

export type ApiYoutubeItem = {
  title: string;
  watch_url: string;
  embed_url: string;
  thumbnail_url: string | null;
  summary: string | null;
  published_at: string | null;
};

export type ApiSippSchedule = {
  hearing_date: string | null;
  hearing_time: string | null;
  case_number: string;
  agenda: string | null;
  courtroom: string | null;
  parties_summary: string | null;
};

export type SippScheduleItem = {
  case_number: string;
  agenda: string;
  hearing_date: string;
  hearing_time: string | null;
  courtroom: string | null;
  parties_summary: string | null;
};

export type ApiIntegrationRun = {
  status: string;
  finished_at: string | null;
  items_synced: number;
  error_message: string | null;
};

export type ApiPaginatedResponse<T> = {
  data: T[];
  current_page: number;
  last_page: number;
  per_page: number;
  total: number;
};

export type ApiHomepageSlide = {
  id: number;
  image_url: string;
  image_alt: string;
  title: string;
  description: string;
  button_label: string | null;
  button_url: string | null;
};

export type ApiHomepageSliderSection = {
  autoplay: boolean;
  interval_ms: number;
  items: ApiHomepageSlide[];
};

export type ApiHomepageResponse = {
  settings: Record<string, unknown>;
  navigation: ApiMenu[];
  hero: {
    title: string;
    tagline: string | null;
    image: string | null;
    quick_links: ApiApplication[];
  };
  homepage_slider?: ApiHomepageSliderSection;
  latest_topics: Record<string, ApiPost[]>;
  sidebar: {
    office_panels: Array<{
      title: string;
      description: string | null;
      meta?: string | null;
    }>;
    personnel_profiles?: PersonnelProfile[];
    innovation_banners: ApiApplication[];
    survey_links: ApiSurvey[];
    ucapan: ApiPost[];
    achievements: ApiPost[];
  };
  statistics: {
    highlights: ApiCaseStatistic[];
  };
  gallery: ApiGalleryItem[];
  surveys: ApiSurvey[];
  visitor_stats: VisitorStats;
  integrations: {
    rss_items: ApiRssItem[];
    youtube_items: ApiYoutubeItem[];
    sipp_items: ApiSippSchedule[];
    health?: Record<string, ApiIntegrationRun | null>;
  };
};

export type ApiNavigationResponse = {
  header: ApiMenu[];
  footer: ApiMenu[];
};

export type ApiPostDetailResponse = {
  post: ApiPost;
  related: ApiPost[];
};

export type ApiPageDetailResponse = {
  page: ApiPost;
};

export type ApiSearchResponse = {
  query: string;
  results: ApiSearchResult[];
};

export type ApiScheduleResponse = ApiPaginatedResponse<ApiSippSchedule>;

export type ApiRssFeedResponse = {
  data: {
    id: number;
    source_name: string;
    title: string;
    link_url: string;
    summary: string | null;
    published_at: string | null;
  }[];
  meta: {
    total: number;
    per_page: number;
    current_page: number;
    last_page: number;
    has_more: boolean;
  };
};
