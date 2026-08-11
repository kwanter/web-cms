# Graph Report - frontend  (2026-08-11)

## Corpus Check
- 252 files · ~100,740 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 1412 nodes · 4030 edges · 78 communities (71 shown, 7 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS · INFERRED: 15 edges (avg confidence: 0.62)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Community 0
- Community 1
- Community 2
- Community 3
- Community 4
- Community 5
- Community 6
- Community 7
- Community 8
- Community 9
- Community 10
- Community 11
- Community 12
- Community 13
- Community 14
- Community 15
- Community 16
- Community 17
- Community 18
- Community 19
- Community 20
- Community 21
- Community 22
- Community 23
- Community 24
- Community 25
- Community 26
- Community 27
- Community 28
- Community 29
- Community 30
- Community 31
- Community 32
- Community 33
- Community 34
- Community 35
- Community 36
- Community 37
- Community 38
- Community 39
- Community 40
- Community 41
- Community 42
- Community 43
- Community 44
- Community 45
- Community 46
- Community 47
- Community 48
- Community 49
- Community 50
- Community 51
- Community 52
- Community 53
- Community 54
- Community 55
- Community 56
- Community 57
- Community 58
- Community 59
- Community 60
- Community 61
- Community 62
- Community 63
- Community 64
- Community 65
- Community 66
- Community 67
- Community 68
- Community 76

## God Nodes (most connected - your core abstractions)
1. `cn()` - 76 edges
2. `Button()` - 74 edges
3. `adminRequest()` - 63 edges
4. `Input()` - 49 edges
5. `Label()` - 38 edges
6. `AdminMediaFile` - 33 edges
7. `DialogContent()` - 30 edges
8. `DialogTitle()` - 30 edges
9. `Dialog()` - 29 edges
10. `DialogHeader()` - 29 edges

## Surprising Connections (you probably didn't know these)
- `backendOrigin()` --calls--> `getBrowserApiBase()`  [EXTRACTED]
  next.config.ts → src/lib/api-config.ts
- `FileDetailsPanelProps` --references--> `AdminMediaFile`  [EXTRACTED]
  src/components/cms/file-details-panel.tsx → src/lib/cms-admin-types.ts
- `HoverPreviewCardProps` --references--> `AdminMediaFile`  [EXTRACTED]
  src/components/cms/hover-preview-card.tsx → src/lib/cms-admin-types.ts
- `MetadataPanelProps` --references--> `AdminMediaFile`  [EXTRACTED]
  src/components/cms/metadata-panel.tsx → src/lib/cms-admin-types.ts
- `QuickActionsDropdownProps` --references--> `AdminMediaFile`  [EXTRACTED]
  src/components/cms/quick-actions-dropdown.tsx → src/lib/cms-admin-types.ts

## Import Cycles
- None detected.

## Communities (78 total, 7 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.06
Nodes (64): ApplicationsPage(), actionBadgeVariant(), actionLabel(), AuditLogRow(), DashboardPage(), StatCard, PagesPage(), STATUS_VARIANT (+56 more)

### Community 1 - "Community 1"
Cohesion: 0.05
Nodes (67): AccessibilitySettingsPage(), defaults, KEYS, parseBool(), CollectionDetailPage(), FileItem, formatBytes(), NewFilePage() (+59 more)

### Community 2 - "Community 2"
Cohesion: 0.06
Nodes (64): collectSourceFiles(), countFindingsBySeverity(), extractFindings(), formatPrettyReport(), getProjectRoot(), main(), normalizeScanOrigin(), parseArgs() (+56 more)

### Community 3 - "Community 3"
Cohesion: 0.07
Nodes (51): galleryFallbackImages, quickLinkFallbackImages, ApiApplication, ApiAuthor, ApiCaseStatistic, ApiGalleryItem, ApiHomepageResponse, ApiIntegrationRun (+43 more)

### Community 4 - "Community 4"
Cohesion: 0.05
Nodes (19): CaseStatisticsChart(), HomeTabs(), isExternalHref(), TopicCard(), MaklumatLightbox(), CardWrapper(), CaseTypeMetric, categoryLabel() (+11 more)

### Community 5 - "Community 5"
Cohesion: 0.14
Nodes (27): BatchRenameModalProps, CreateCollectionModalProps, MsOfficeCleanup, ImageAltDialog(), ImageAltDialogProps, ASPECT_OPTIONS, getCroppedImage(), ImageCropDialog() (+19 more)

### Community 6 - "Community 6"
Cohesion: 0.07
Nodes (38): AdminApiError, AdminRssStatusResponse, BulkRenameMode, MediaFilesListParams, SyncStatisticsResponse, ValidationError, VisitorBreakdownResponse, VisitorRangeResponse (+30 more)

### Community 7 - "Community 7"
Cohesion: 0.11
Nodes (28): AutoCheckBanner(), formatCheckedAt(), SystemUpdatesPage(), updateTone(), ButtonTone, OperationActionBar(), OperationButton(), OperationDangerZone() (+20 more)

### Community 8 - "Community 8"
Cohesion: 0.10
Nodes (14): GalleryEditor(), StatisticEditor(), StatisticEditorProps, SurveyEditor(), SurveyEditorProps, UserEditor(), adminCreate(), adminShow() (+6 more)

### Community 9 - "Community 9"
Cohesion: 0.14
Nodes (13): ArtikelDetailPage(), NewsDetailPage(), KegiatanDetailPage(), LelangDetailPage(), LiputanDetailPage(), PengumumanDetailPage(), PrestasiDetailPage(), PreviewPostPage() (+5 more)

### Community 10 - "Community 10"
Cohesion: 0.14
Nodes (16): defaults, KEYS, parseBool(), TextToSpeechSettingsPage(), DateRangePickerProps, FileFilters(), FileFiltersProps, TYPE_FILTERS (+8 more)

### Community 11 - "Community 11"
Cohesion: 0.12
Nodes (25): commandIcon(), setBlockType(), getWpToolbarBlockType(), HeadingReadableEditor, WpToolbarBlockType, TableCommandButton(), TableInsertPicker(), TableToolbar() (+17 more)

### Community 12 - "Community 12"
Cohesion: 0.07
Nodes (28): dom, dom.iterable, esnext, .next/dev/types/**/*.ts, next-env.d.ts, .next/types/**/*.ts, node_modules, **/*.ts (+20 more)

### Community 13 - "Community 13"
Cohesion: 0.16
Nodes (18): CollectionSelectorProps, GalleryEditorProps, MEDIA_TYPE_OPTIONS, MediaType, UserEditorProps, DocumentSettings(), ExcerptPanel(), FeaturedImagePanel() (+10 more)

### Community 14 - "Community 14"
Cohesion: 0.11
Nodes (21): extractYouTubeId(), GalleryPage(), MEDIA_TYPE_LABELS, MediaType, DashboardLayout(), NAV_ITEMS, NavItem, CmsLoginPage() (+13 more)

### Community 15 - "Community 15"
Cohesion: 0.12
Nodes (26): SearchPage(), StatisticsPage(), SearchScreen(), StatisticsScreen(), getCaseStatistics(), searchPublicContent(), categoryLabel(), categoryRoute() (+18 more)

### Community 16 - "Community 16"
Cohesion: 0.15
Nodes (21): hitsByIp, POST(), rateLimited(), safePath(), safeReferer(), StaticTemplatePage(), PreviewPagePage(), StaticPageScreen() (+13 more)

### Community 17 - "Community 17"
Cohesion: 0.09
Nodes (26): CollectionEditPage(), TrashPage(), RssFeedsPage(), SippSchedulesPage(), BatchRenameModal(), CreateCollectionModal(), TrashGrid(), adminRequest() (+18 more)

### Community 18 - "Community 18"
Cohesion: 0.11
Nodes (8): WpBlockCanvasHandle, WpEditorCanvas(), SidebarTab, WpEditorScreen(), WpLiveEditorState, WpEditorTopbar(), WpEditorScreenProps, WpTitleField()

### Community 19 - "Community 19"
Cohesion: 0.18
Nodes (16): ArtikelPage(), NewsListingPage(), KegiatanPage(), ProcurementPage(), LiputanPage(), AnnouncementPage(), AchievementPage(), RelaasPage() (+8 more)

### Community 20 - "Community 20"
Cohesion: 0.14
Nodes (23): getServerApiBase(), ApiCredentialKind, buildBuildV1CanonicalString(), buildRuntimeCanonicalString(), buildSignedPath(), describeNodeError(), hashBody(), isValidHexSecret() (+15 more)

### Community 21 - "Community 21"
Cohesion: 0.14
Nodes (18): ContactPage(), PublicLayout(), MaklumatPage(), HomePage(), StickyMenuPreviewPage(), PublicChrome(), ContactScreen(), HomeScreen() (+10 more)

### Community 22 - "Community 22"
Cohesion: 0.12
Nodes (16): ALLOWED_EXTENSIONS, AttachmentDialog(), AttachmentDialogProps, formatBytes(), Tab, FileGridProps, FilePreviewProps, FileRenameModalProps (+8 more)

### Community 23 - "Community 23"
Cohesion: 0.17
Nodes (17): buildSafeImageStyle(), cssLength(), IMAGE_ALIGNMENTS, IMAGE_ASPECT_RATIOS, IMAGE_OBJECT_POSITIONS, IMAGE_RADIUS_PRESETS, IMAGE_SIZE_PRESETS, ImageAlignment (+9 more)

### Community 24 - "Community 24"
Cohesion: 0.19
Nodes (12): FRIENDLY_LABELS, GROUP_LABELS, ImageEditorModalProps, BlockSettings(), SidebarTab, WpEditorSidebar(), Tabs(), TabsContent() (+4 more)

### Community 25 - "Community 25"
Cohesion: 0.15
Nodes (16): AccessibilityControls(), AccessibilityControlsProps, DEFAULT_ACCESSIBILITY, DEFAULT_TTS, findReadableElement(), getInitialValue(), isIgnoredElement(), normalizeText() (+8 more)

### Community 26 - "Community 26"
Cohesion: 0.13
Nodes (13): formatDate(), RssSidebarWidget(), SidebarRssItem, SidebarRssItemRow(), SOURCE_COLORS, SOURCE_LABELS, formatDate(), RssFeedItem (+5 more)

### Community 27 - "Community 27"
Cohesion: 0.17
Nodes (15): backendOrigin(), contentSecurityPolicy(), nextConfig, GalleryBatchEditor(), AchievementScreen(), ApiConfigError, classifyMalformedUrl(), getBrowserApiBase() (+7 more)

### Community 28 - "Community 28"
Cohesion: 0.17
Nodes (13): formatDateTimeLocal(), PageEditor(), PageEditorProps, parseDateTimeLocal(), STATUS_OPTIONS, titleToSlug(), RichTextEditor(), adminPreview() (+5 more)

### Community 29 - "Community 29"
Cohesion: 0.11
Nodes (17): aliases, components, hooks, lib, ui, utils, iconLibrary, rsc (+9 more)

### Community 30 - "Community 30"
Cohesion: 0.24
Nodes (16): ActionName, formatDate(), formatMaybeNumber(), metaBool(), metaNumber(), metaText(), RunCard(), runMeta() (+8 more)

### Community 31 - "Community 31"
Cohesion: 0.23
Nodes (14): buildParentOptions(), cn(), EMPTY_FORM, flattenMenuTree(), LocationFilter, MenusPage(), MenuWithDepth, SortableMenuItem() (+6 more)

### Community 32 - "Community 32"
Cohesion: 0.22
Nodes (8): slugify(), WP_POST_CATEGORY_OPTIONS, WpContentType, WpDocumentPatch, WpEditorDocument, WpSaveState, WpStatus, WpPreviewMenu()

### Community 33 - "Community 33"
Cohesion: 0.24
Nodes (14): BLOCK_TYPES, buildOutlineFromEditor(), buildOutlineFromTiptapJson(), filenameFromSrc(), getBlockLabel(), getLiveEditorState(), getNodeSize(), getNodeText() (+6 more)

### Community 34 - "Community 34"
Cohesion: 0.12
Nodes (8): ApiAuthError, ApiContractError, ApiPayloadError, ApiRequestError, ApiServerError, ApiThrottledError, ApiTransportError, CmsRequestError

### Community 35 - "Community 35"
Cohesion: 0.20
Nodes (11): SchedulePage(), JadwalSidangWidget(), ScheduleCardList(), ScheduleScreen(), buildUrl(), getJadwalSidang(), getJson(), getJadwalSidang() (+3 more)

### Community 36 - "Community 36"
Cohesion: 0.14
Nodes (12): APP_PATHS, dynKeys, errors, INTENTIONAL_DYNAMIC, MANIFEST, notes, prerender, ROOT (+4 more)

### Community 37 - "Community 37"
Cohesion: 0.22
Nodes (9): CATEGORY_OPTIONS, formatDateTimeLocal(), parseDateTimeLocal(), PostEditor(), PostEditorProps, resolveContentAssetUrls(), STATUS_OPTIONS, titleToSlug() (+1 more)

### Community 38 - "Community 38"
Cohesion: 0.26
Nodes (9): ActionLink(), ApplicationCarousel(), isExternalHref(), InnovationBannerSlider(), isExternalHref(), isExternalHref(), SidebarInfoSlider(), useRotatingIndex() (+1 more)

### Community 39 - "Community 39"
Cohesion: 0.31
Nodes (13): useWpEditorDocument(), createEmptyWpDocument(), loadWpEditorDocument(), mapAdminPostToWpDocument(), mapWpDocumentToPayload(), normalizeStatus(), previewWpEditorDocument(), saveWpEditorDocument() (+5 more)

### Community 40 - "Community 40"
Cohesion: 0.21
Nodes (8): AdvancedFiltersProps, DateRangePicker(), MultiSelect(), MultiSelectProps, SizeRangeSlider(), Separator(), AdminUser, MediaFileFilters

### Community 41 - "Community 41"
Cohesion: 0.27
Nodes (10): CollectionsPage(), BulkActionsBar(), BulkActionsBarProps, CollectionSelector(), addFilesToCollection(), bulkDownloadMediaFiles(), bulkRestoreMediaFiles(), bulkToggleFileFavorite() (+2 more)

### Community 42 - "Community 42"
Cohesion: 0.26
Nodes (11): isServerApiConfigured(), applyMaintenanceNoStore(), applyPublicProxyNoStore(), checkMaintenance(), config, EXCLUDED_PREFIXES, healthCache, isCmsPath() (+3 more)

### Community 43 - "Community 43"
Cohesion: 0.29
Nodes (9): AddMediaDialog(), FilesPage(), FileHeader(), FileHeaderProps, formatBytes(), TrashHeaderProps, getMediaFileStats(), listMediaFiles() (+1 more)

### Community 44 - "Community 44"
Cohesion: 0.25
Nodes (10): FileGrid(), FileRenameModal(), FileReplaceModal(), QuickActionsDropdown(), QuickActionsDropdownProps, downloadMediaFile(), moveFileToTrash(), renameMediaFile() (+2 more)

### Community 45 - "Community 45"
Cohesion: 0.42
Nodes (11): ADMIN_API_BASE, adminFormRequest(), adminUpload(), adminUploadAttachment(), adminUploadImage(), adminUploadPostMedia(), ensureCsrfToken(), getCsrfTokenFromCookie() (+3 more)

### Community 46 - "Community 46"
Cohesion: 0.44
Nodes (8): BudgetExceededError, checkBudget(), createBudgetObserver(), ensureLedger(), getConfig(), main(), readLedger(), recordAttempt()

### Community 47 - "Community 47"
Cohesion: 0.36
Nodes (9): collectSecrets(), derivePatterns(), main(), IMPORTANT: This script NEVER prints the secret patterns or matched bytes, SCAN_DIRS, scanDirectory(), scanFile(), scanPackage() (+1 more)

### Community 48 - "Community 48"
Cohesion: 0.27
Nodes (5): ApplicationEditor(), ApplicationEditorProps, titleToSlug(), AdminApplication, AdminApplicationFormData

### Community 49 - "Community 49"
Cohesion: 0.24
Nodes (8): MONTH_NAMES, MONTH_PREFIX, VisitorAnalyticsPage(), getVisitorBreakdown(), getVisitorOverview(), getVisitorRange(), VisitorBreakdownRow, VisitorOverview

### Community 50 - "Community 50"
Cohesion: 0.31
Nodes (8): normalizeImagePatch(), escapeHtml(), imageHtml(), WpBlockCanvas(), WpImage, WpTableCell, WpTableHeader, WpImageInsertValue

### Community 51 - "Community 51"
Cohesion: 0.33
Nodes (7): fetchStatus(), formatRelative(), StatusPage(), StatusResponse, StatusTile(), StatusTileProps, getBackendOrigin()

### Community 52 - "Community 52"
Cohesion: 0.36
Nodes (6): RFC-3986, canonicalizeQuery(), MalformedQueryError, percentDecode(), rawQueryFromPairs(), rfc3986EncodeUtf8()

### Community 53 - "Community 53"
Cohesion: 0.29
Nodes (5): lora, marcellus, metadata, sourceSans, Toaster()

### Community 54 - "Community 54"
Cohesion: 0.29
Nodes (5): files, FORBIDDEN, hits, ROOT, STATIC_DIR

### Community 55 - "Community 55"
Cohesion: 0.38
Nodes (6): GalleryPage(), GalleryScreen(), getGallery(), EMBED_HOSTS, mapGalleryScreenData(), safeRemoteUrl()

### Community 56 - "Community 56"
Cohesion: 0.38
Nodes (7): buildGalleryHtml(), fileToGalleryImage(), WpGalleryInsertDialog(), fileToImageValue(), WpMediaInsertDialog(), resolveAdminAssetUrl(), resolveBackendBaseUrl()

### Community 57 - "Community 57"
Cohesion: 0.33
Nodes (5): dir, keepAliveTimeout, nextConfig, path, { startServer }

### Community 58 - "Community 58"
Cohesion: 0.47
Nodes (5): ApplicationsPage(), ApplicationsScreen(), getApplications(), mapApplicationListItem(), mapApplicationsScreenData()

### Community 59 - "Community 59"
Cohesion: 0.47
Nodes (5): GalleryCard(), GalleryViewer(), isVideo(), TabKey, TABS

### Community 62 - "Community 62"
Cohesion: 0.60
Nodes (4): SurveyPage(), SurveyScreen(), getLatestSurveys(), mapSurveyScreenData()

### Community 63 - "Community 63"
Cohesion: 0.60
Nodes (4): ALLOWED_EMBED_HOSTS, IframeComponent(), IframeExtension, isSafeEmbedSrc()

### Community 64 - "Community 64"
Cohesion: 0.50
Nodes (3): BudgetExceededError, SignedAttemptObservation, SignedAttemptObserver

## Knowledge Gaps
- **214 isolated node(s):** `$schema`, `style`, `rsc`, `tsx`, `config` (+209 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **7 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Button()` connect `Community 5` to `Community 0`, `Community 1`, `Community 8`, `Community 10`, `Community 11`, `Community 13`, `Community 14`, `Community 22`, `Community 23`, `Community 24`, `Community 28`, `Community 31`, `Community 32`, `Community 33`, `Community 37`, `Community 40`, `Community 41`, `Community 43`, `Community 44`, `Community 48`?**
  _High betweenness centrality (0.071) - this node is a cross-community bridge._
- **Why does `cn()` connect `Community 0` to `Community 1`, `Community 5`, `Community 40`, `Community 10`, `Community 13`, `Community 24`, `Community 28`?**
  _High betweenness centrality (0.027) - this node is a cross-community bridge._
- **Why does `main()` connect `Community 2` to `Community 27`?**
  _High betweenness centrality (0.021) - this node is a cross-community bridge._
- **What connects `$schema`, `style`, `rsc` to the rest of the system?**
  _214 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.060398078242964996 - nodes in this community are weakly interconnected._
- **Should `Community 1` be split into smaller, more focused modules?**
  _Cohesion score 0.05132788559754852 - nodes in this community are weakly interconnected._
- **Should `Community 2` be split into smaller, more focused modules?**
  _Cohesion score 0.05507246376811594 - nodes in this community are weakly interconnected._