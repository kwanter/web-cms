// ── Auth types ──────────────────────────────────────────────

export type UserRole = "admin_it" | "staff_humas";

export type AuthUser = {
  id: number;
  nip: string;
  name: string;
  role: UserRole;
  last_login_at: string | null;
};

export type LoginRequest = {
  nip: string;
  password: string;
};

export type PasswordChangeRequest = {
  current_password: string;
  password: string;
  password_confirmation: string;
};

export type ApiAuthResponse = {
  user: AuthUser;
};

export type ApiLoginResponse = ApiAuthResponse & {
  message: string;
};

export type AuthState = {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
};

// ── Admin API response types ───────────────────────────────

export type AdminPaginationMeta = {
  current_page: number;
  from?: number;
  last_page: number;
  per_page: number;
  to?: number;
  total: number;
  /** Optional per-status totals on posts list responses; absent elsewhere. */
  counts?: {
    published?: number;
    draft?: number;
    scheduled?: number;
  };
};

export type AdminPaginatedResponse<T> = {
  data: T[];
  links?: Record<string, string>;
  meta: AdminPaginationMeta;
};

export type AdminResourceResponse<T> = {
  data: T;
  message?: string;
};

export type AdminErrorResponse = {
  message: string;
  errors?: Record<string, string[]>;
};

export type SystemUpdate = {
  id: number;
  version: string | null;
  from_version: string | null;
  git_sha: string | null;
  status: string;
  channel: string;
  release_url: string | null;
  artifact_path: string | null;
  checksum: string | null;
  backup_path: string | null;
  started_by: number | null;
  started_at: string | null;
  finished_at: string | null;
  logs: Array<{ at: string; message: string; context?: Record<string, unknown> }> | null;
  manifest: Record<string, unknown> | null;
  error: string | null;
  created_at: string;
  updated_at: string;
};

export type SystemUpdateIndexResponse = {
  current_version: string;
  enabled: boolean;
  driver: string;
  frontend_restart_command_configured: boolean;
  auto_check: SystemUpdateAutoCheck | null;
  data: SystemUpdate[];
};

export type SystemUpdateAutoCheck = {
  checked_at: string;
  latest_version?: string;
  current_version?: string;
  update_available?: boolean;
  release_url?: string | null;
  published_at?: string | null;
  body?: string | null;
  error?: string;
};

export type SystemUpdateCheckResponse = {
  current_version: string;
  latest: {
    version: string;
    tag_name: string | null;
    release_url: string | null;
    published_at: string | null;
    body: string | null;
  };
  update_available: boolean;
};

export type WordPressImportRun = {
  id: number;
  source_type: string;
  source_path: string;
  status: string;
  imported_count: number;
  skipped_count: number;
  failed_count: number;
  started_at: string | null;
  finished_at: string | null;
  error_message: string | null;
  meta_json?: Record<string, unknown> | null;
  created_at?: string;
  updated_at?: string;
};

export type WordPressImportStatusResponse = {
  default_base_url: string;
  latest: WordPressImportRun | null;
  data: WordPressImportRun[];
};

export type WordPressImportRequest = {
  base_url: string;
  limit?: number | null;
  no_media?: boolean;
  force?: boolean;
  with_pages?: boolean;
  only_type?: "post" | "page" | "";
};

export type WordPressMediaImportRequest = {
  base_url: string;
  page?: number | null;
  limit?: number | null;
  force?: boolean;
  only_type?: "post";
  with_pages?: false;
};

export type WordPressMediaImportResponse = {
  message: string;
  queue: string;
  base_url: string;
  page: number;
  limit: number | null;
  only_type: "post";
  with_pages: false;
  force: boolean;
};

export type WordPressAnalyzeResponse = {
  base_url: string;
  posts_count: number;
  pages_count?: number;
  media_count: number;
  categories: Array<{ id: number | null; slug: string; name: string; count?: number; mapped_to?: string }>;
  tags?: Array<{ id: number | null; slug: string; name: string; count?: number }>;
  sample_posts: Array<{
    id: number | null;
    title: string;
    slug: string;
    date?: string;
    embedded_media_count?: number;
    has_featured_media?: boolean;
    categories?: string[];
    tags?: string[];
  }>;
  sample_pages?: Array<{
    id: number | null;
    title: string;
    slug: string;
    parent?: number;
    has_featured_media?: boolean;
    embedded_media_count?: number;
  }>;
  warnings: string[];
};

// ── Dashboard ──────────────────────────────────────────────

export type DashboardStats = {
  posts_count: number;
  posts_draft: number;
  posts_published: number;
  posts_scheduled: number;
  pages_count: number;
  gallery_count: number;
  applications_count: number;
  recent_posts: Array<{
    id: number;
    title: string;
    slug: string;
    status: string;
    published_at: string | null;
  }>;
};

// ── Admin Post / Page ──────────────────────────────────────

export type AdminPost = {
  id: number;
  title: string;
  slug: string;
  excerpt: string | null;
  content: string | null;
  post_type: "post" | "page";
  type_category: string | null;
  status: "draft" | "published" | "scheduled";
  featured_image_path: string | null;
  featured_image_disk: string | null;
  video_url: string | null;
  sync_to_gallery: boolean;
  is_featured: boolean;
  pdf_viewer_enabled: boolean;
  seo_title: string | null;
  seo_description: string | null;
  published_at: string | null;
  author_id: number | null;
  author: { id: number; name: string } | null;
  media?: Array<{
    id: number;
    title: string | null;
    file_path: string | null;
    embed_url: string | null;
    caption: string | null;
    media_type: string;
    sync_to_gallery: boolean;
  }>;
  categories?: string[];
  tags?: string[];
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
};

export type AdminPostFormData = {
  title: string;
  slug?: string;
  excerpt?: string;
  content?: string;
  type_category?: string;
  status?: "draft" | "published" | "scheduled";
  featured_image_path?: string | null;
  video_url?: string | null;
  sync_to_gallery?: boolean;
  pdf_viewer_enabled?: boolean;
  published_at?: string | null;
  categories?: string[];
  tags?: string[];
};

// ── Admin Gallery Item ─────────────────────────────────────

export type AdminGalleryItem = {
  video_category?: import("./cms-types").VideoCategory | null;
  id: number;
  title: string;
  media_type: "image" | "video_upload" | "youtube_embed";
  file_path: string | null;
  disk: string | null;
  thumbnail_path: string | null;
  embed_url: string | null;
  source_post_id: number | null;
  is_featured: boolean;
  is_active: boolean;
  published_at: string | null;
  sort_order: number;
  media_file_id: number | null;
  url: string;
  mime_type: string | null;
  size: number | null;
  deleted_at: string | null;
  trash_expires_at: string | null;
  created_at: string;
  updated_at: string;
};

export type AdminGalleryFormData = {
  video_category?: import("./cms-types").VideoCategory | null;
  title: string;
  media_type: "image" | "video_upload" | "youtube_embed";
  embed_url?: string;
  is_active?: boolean;
  sort_order?: number;
};

// ── Admin Menu ─────────────────────────────────────────────

export type AdminMenu = {
  id: number;
  label: string;
  url: string;
  target: string | null;
  icon: string | null;
  link_type: "post" | "page" | "route" | "external";
  linked_post_id: number | null;
  menu_location: "header" | "footer";  // Note: API returns menu_location, not location
  parent_id: number | null;
  sort_order: number;
  is_active: boolean;
  children: AdminMenu[];
  created_at: string;
  updated_at: string;
};

export type AdminMenuFormData = {
  label: string;
  url: string;
  target?: string;
  icon?: string | null;
  link_type?: string | null;
  linked_post_id?: number | null;
  menu_location: "header" | "footer";  // Note: API expects menu_location
  parent_id?: number | null;
  sort_order?: number;
  is_active?: boolean;
};

// ── Admin Application ──────────────────────────────────────

export type AdminApplication = {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  url_link: string;
  icon_path: string | null;
  banner_path: string | null;
  category: string;
  location: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type AdminApplicationFormData = {
  name: string;
  slug?: string;
  description?: string;
  url_link: string;
  category?: string;
  location?: string;
  is_active?: boolean;
  banner?: File | null;
};

// ── Admin Survey ───────────────────────────────────────────

export type AdminSurvey = {
  id: number;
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
  created_at: string;
  updated_at: string;
};


export type AdminSurveyFormData = {
  survey_type: string;
  period: string;
  score?: number | string | null;
  max_score?: number | string | null;
  link_detail?: string | null;
  summary?: string | null;
  respondents_total?: number | null;
  respondents_male?: number | null;
  respondents_female?: number | null;
  edu_tidak_sekolah?: number | null;
  edu_sd?: number | null;
  edu_smp?: number | null;
  edu_sma_smk?: number | null;
  edu_d1?: number | null;
  edu_d2?: number | null;
  edu_d3?: number | null;
  edu_d4?: number | null;
  edu_s1?: number | null;
  edu_s2?: number | null;
  edu_s3?: number | null;
};

// ── Admin Case Statistic ───────────────────────────────────

export type AdminCaseStatistic = {
  id: number;
  period: string;
  case_type: string;
  classification: string;
  sisa_bulan_lalu: number;
  perkara_masuk: number;
  putus: number;
  minutasi: number;
  belum_minutasi: number;
  sisa: number;
  created_at: string;
  updated_at: string;
};

export type AdminCaseStatisticFormData = {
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

// ── Admin User ─────────────────────────────────────────────

export type AdminUser = {
  id: number;
  nip: string;
  name: string;
  role: UserRole;
  is_active: boolean;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
};

export type AdminUserFormData = {
  nip: string;
  name: string;
  role: UserRole;
  password?: string;
  is_active?: boolean;
};

// ── Admin Audit Log ────────────────────────────────────────

export type AdminAuditLog = {
  id: number;
  user_id: number | null;
  user_name: string | null;
  action_type: string;
  module: string | null;
  record_type: string | null;
  record_id: number | null;
  ip_address: string | null;
  user_agent: string | null;
  changes_json: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
};

// ── Admin Setting ──────────────────────────────────────────

export type AdminSetting = {
  group: string;
  key: string;
  value: string;
  is_public: boolean;
};

export type AdminSettingGroup = {
  group: string;
  label: string;
  settings: AdminSetting[];
};

// ── Admin SIPP Schedule ─────────────────────────────────────

export type AdminSippSchedule = {
  id: number;
  external_id: string;
  hearing_date: string;
  hearing_time: string;
  case_number: string;
  agenda: string;
  courtroom: string | null;
  parties_summary: string | null;
  source_url: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

// `partial` is a first-class status value (T4). There is no is_partial flag.
export type AdminIntegrationRunStatus = "running" | "success" | "partial" | "failed";

// Typed metadata for a SIPP schedule sync aggregate run. Mirrors the PHP
// IntegrationRunResource `meta` shape (see SippSyncSummary::toArray). Null for
// non-SIPP integrations (RSS, sipp_stats) which do not produce these keys.
export type AdminSippRunMeta = {
  operation: "rolling_window" | "single_date" | null;
  requested_dates: string[];
  successful_dates: string[];
  failed_dates: Array<{ date: string; message: string }>;
  warnings: string[];
  rows_upserted: number;
  rows_deactivated: number;
};

export type AdminIntegrationRun = {
  id: number;
  integration_name: string;
  source: string | null;
  status: AdminIntegrationRunStatus;
  items_synced: number | null;
  error_message: string | null;
  started_at: string;
  finished_at: string | null;
  // Present only for `sipp` schedule runs; null for other integrations.
  meta?: AdminSippRunMeta | null;
};

export type AdminSippStatusResponse = {
  data: AdminIntegrationRun | null;
  stats: {
    total: number;
    active: number;
  };
};

// 200 response envelope for POST /admin/sipp-schedules/sync (T4).
// Mirrors SippSyncSummary::toArray + the wrapped IntegrationRun resource.
export type AdminSippSyncResponse = {
  data: AdminIntegrationRun | null;
  status: AdminIntegrationRunStatus;
  synced_count: number;
  deactivated_count: number;
  requested_dates: string[];
  successful_dates: string[];
  failed_dates: Array<{ date: string; message: string }>;
  warnings: string[];
  lock: { acquired: true };
};

// 409 Conflict response when a SIPP sync is already in flight (T4).
// No new IntegrationRun row is created in this case.
export type AdminSippSyncConflictResponse = {
  lock: { acquired: false };
  active_run_id: number | null;
  message?: string;
};

// Response for POST /admin/sipp-schedules/push-token — the office-LAN
// machine's Sanctum token (plaintext, shown exactly once) plus a
// ready-to-run command line.
export type AdminSippPushTokenResponse = {
  token: string;
  command: string;
};

// Response for POST /admin/sipp-schedules/ping — reachability + key probe
// from THIS server toward the SIPP web (DNS + HTTP + API key acceptance).
export type AdminSippPingResponse = {
  reachable: boolean;
  host: string;
  resolved_ips: string[];
  private_ip: boolean;
  http_status: number | null;
  key: {
    configured: boolean;
    sent: boolean;
    valid: boolean | null;
  };
  message: string;
  rate_limit_per_minute?: number;
  checked_at?: string;
};

// ── Admin RSS ───────────────────────────────────────────────

export type AdminRssItem = {
  id: number;
  source_name: string;
  title: string;
  link_url: string;
  summary: string | null;
  published_at: string | null;
};

export type AdminYoutubeItem = {
  id: number;
  video_id: string;
  source_name: string;
  title: string;
  watch_url: string;
  thumbnail_url: string | null;
  summary: string | null;
  published_at: string | null;
  is_active: boolean;
};

// ── Admin Collection ────────────────────────────────────────

export type AdminCollection = {
  id: number;
  name: string;
  slug: string;
  description: string | null;
  created_by: number | null;
  creator?: AdminUser;
  media_count?: number;
  created_at: string;
  updated_at: string;
};

// ── Admin Media File ────────────────────────────────────────

export type AdminMediaFile = {
  id: number;
  filename: string;
  original_name: string;
  mime_type: string;
  size: number;
  formatted_size?: string;
  disk: string;
  path: string;
  url: string;
  alt_text?: string;
  description?: string;
  is_favorite: boolean;
  deleted_at?: string | null;
  trash_expires_at?: string | null;
  uploaded_by: number | null;
  uploader?: { id: number; name: string } | null;
  collections?: AdminCollection[];
  created_at: string;
  updated_at: string;
  is_image?: boolean;
  is_pdf?: boolean;
  is_video?: boolean;
};

export type AdminMediaFileStats = {
  total: number;
  // null when the library is empty — SQL SUM over zero rows.
  total_size: number | null;
  images: number;
  videos: number;
  pdfs: number;
  documents: number;
};

export type TrashStats = AdminMediaFileStats & {
  trash_count: number;
  expiring_soon: number;
};

export type AdminMediaFileFormData = {
  file: File;
};

// ── File Usage ─────────────────────────────────────────────

export type FileUsage = {
  file: {
    id: number;
    filename: string;
  };
  usage: {
    posts: Array<{ id: number; title: string }>;
    pages: Array<{ id: number; title: string }>;
    collections: Array<{ id: number; name: string }>;
  };
  total_references: number;
  safe_to_delete: boolean;
};

// ── Media File Filters ─────────────────────────────────────

export type MediaFileFilters = {
  type?: string;
  search?: string;
  favorites?: boolean;
  date_from?: string;
  date_to?: string;
  size_min?: number;
  size_max?: number;
  uploader?: number;
  collections?: number[];
};
export type AdminPersonnelProfile = {
  id: number;
  category: "role_model" | "change_agent";
  name: string;
  position: string;
  period: string;
  photo_url: string;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type AdminHomepageSlide = {
  id: number;
  media_file_id: number | null;
  image_alt: string;
  title: string;
  description: string;
  button_label: string | null;
  button_url: string | null;
  sort_order: number;
  is_active: boolean;
  image_url: string | null;
  created_at: string;
  updated_at: string;
};
