# Graph Report - web-cms  (2026-08-11)

## Corpus Check
- 635 files · ~744,372 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 3750 nodes · 9561 edges · 219 communities (183 shown, 36 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 403 edges (avg confidence: 0.79)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `845cd480`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- cms-admin-client.ts
- MediaFile
- cn
- Illuminate\Http\Request
- User
- Illuminate\Database\Eloquent\Model
- button.tsx
- collections/[id]/page.tsx
- card.tsx
- cms-admin-types.ts
- SystemUpdate
- BootstrapService
- WordPressRestImporter
- system-updates/page.tsx
- cms-mappers.ts
- public-pages.tsx
- AdminAccess.php
- Symfony\Component\HttpFoundation\Response
- cms-transport.ts
- Filament\Tables\Table
- PathValidator
- Filament\Schemas\Schema
- Journal
- mysql-health-check.sh
- Illuminate\Console\Command
- SippSyncService
- RecoveryMarker
- FrontendOperationService
- cms-client.ts
- run-full-scan.sh
- rss-sidebar-widget.tsx
- secrets-scanner.sh
- env-validator.sh
- config-audit.sh
- menus/page.tsx
- mapPostDetailScreenData
- wp-editor-api.ts
- StagePhase
- mapHomeScreenData
- types.ts
- Setting
- wp-inline-toolbar.tsx
- FaultInjection
- AuditLogger
- ControlRoot
- LayoutMap
- SchemaLifecycle
- ConfigurationValidator
- wp-editor-screen.tsx
- getPosts
- public-chrome.tsx
- wp-media-insert-dialog.tsx
- mapChromeViewModel
- VisitorStatsService
- SecurityAuditService
- image-settings.tsx
- ReconcilePhase
- Filament\Resources\Pages\EditRecord
- IntegrationRun
- OperationPersistence
- serena_client.py
- .collect
- ExternalFlock
- ActivatePhase
- bootstrap-v1.php
- DirectoryIdentity
- DependencyAuditService
- RollbackPhase
- run-scan.ts
- wp-editor-state.ts
- AdminPanelProvider.php
- Survey
- check-isr-manifest.mjs
- useRotatingIndex
- Posts/PostResource.php
- ScanResult
- ReleaseInstaller
- StartVerifier
- .parent
- RunSystemUpdate.php
- PackageManifestValidator
- proxy.ts
- bundle-analyzer.ts
- security-scanner.ts
- Users/UserResource.php
- ReportGeneratorService
- setup-github-mcp.sh
- ProjectScanCommand
- SurveyResource.php
- .handle
- build-ledger.mjs
- scan-secrets.mjs
- wp-block-canvas.tsx
- WordPressImportController
- .log
- ImportAudit
- getBackendOrigin
- ArtifactDownloader
- GitHubReleaseClient
- canonical-query.ts
- app/layout.tsx
- InventoryDigest
- check-client-boundary.mjs
- galeri/page.tsx
- Application
- SippScheduleParseResult
- AdminAccess
- ImportRun
- server.js
- batch-rename-modal.tsx
- gallery-viewer.tsx
- iframe.tsx
- cpanel-preflight.sh
- cpanel-split-packages.py
- build-ledger.d.mts
- SmokeTester
- Filament\Resources\Pages\CreateRecord
- BackedEnum
- GalleryItemResource
- MenuResource
- ScanFinding
- Illuminate\Http\JsonResponse
- compilerOptions
- maintenance/layout.tsx
- tiptap-extension-resize-image.d.ts
- Illuminate\Database\Eloquent\Casts\Attribute
- components.json
- pre-commit
- cpanel-deploy.sh
- cpanel-package.sh
- preflight.sh
- GalleryItem
- Menu
- middleware
- ScanException
- Illuminate\Database\Eloquent\Factories\Factory
- ResizeObserverMock
- api-config.ts
- VersionChecker
- eslint.config.mjs
- next-env.d.ts

## God Nodes (most connected - your core abstractions)
1. `SystemUpdate` - 109 edges
2. `Post` - 79 edges
3. `cn()` - 76 edges
4. `Button()` - 74 edges
5. `Controller` - 71 edges
6. `User` - 67 edges
7. `WordPressRestImporter` - 65 edges
8. `adminRequest()` - 63 edges
9. `FrontendOperationService` - 58 edges
10. `MediaFile` - 56 edges

## Surprising Connections (you probably didn't know these)
- `down()` --calls--> `Setting`  [INFERRED]
  backend/database/migrations/2026_05_19_081600_add_accessibility_tts_settings.php → backend/app/Models/Setting.php
- `up()` --calls--> `Setting`  [INFERRED]
  backend/database/migrations/2026_05_19_081600_add_accessibility_tts_settings.php → backend/app/Models/Setting.php
- `DashboardPage()` --calls--> `adminList()`  [EXTRACTED]
  frontend/src/app/cms/dashboard/page.tsx → frontend/src/lib/cms-admin-client.ts
- `FileRenameModalProps` --references--> `AdminMediaFile`  [EXTRACTED]
  frontend/src/components/cms/file-rename-modal.tsx → frontend/src/lib/cms-admin-types.ts
- `MediaLibraryBrowserProps` --references--> `AdminMediaFile`  [EXTRACTED]
  frontend/src/components/cms/media-library-browser.tsx → frontend/src/lib/cms-admin-types.ts

## Import Cycles
- None detected.

## Communities (219 total, 36 thin omitted)

### Community 0 - "cms-admin-client.ts"
Cohesion: 0.04
Nodes (90): CollectionEditPage(), extractYouTubeId(), GalleryPage(), SippSchedulesPage(), SystemUpdatesPage(), MONTH_NAMES, MONTH_PREFIX, VisitorAnalyticsPage() (+82 more)

### Community 1 - "MediaFile"
Cohesion: 0.05
Nodes (14): MediaFileController, Response, BulkFavoriteRequest, BulkRenameRequest, BulkRestoreRequest, BulkTrashRequest, RenameMediaFileRequest, ReplaceMediaFileRequest (+6 more)

### Community 2 - "cn"
Cohesion: 0.06
Nodes (80): ApplicationsPage(), MEDIA_TYPE_LABELS, MediaType, PagesPage(), STATUS_VARIANT, PostsPage(), STATUS_LABEL, STATUS_VARIANT (+72 more)

### Community 3 - "Illuminate\Http\Request"
Cohesion: 0.05
Nodes (27): CutoverNonceController, AdminVisitorController, AuditLogController, SettingController, UploadController, ApplicationController, CaseStatisticController, JadwalSidangController (+19 more)

### Community 4 - "User"
Cohesion: 0.04
Nodes (16): CollectionController, UserController, StoreCollectionRequest, UpdateCollectionRequest, Collection, User, CollectionPolicy, GalleryItemPolicy (+8 more)

### Community 5 - "Illuminate\Database\Eloquent\Model"
Cohesion: 0.06
Nodes (17): CaseStatisticController, AuditLog, CaseStatistic, RssItem, SippSchedule, VisitorEvent, VisitorStat, YoutubeItem (+9 more)

### Community 6 - "button.tsx"
Cohesion: 0.08
Nodes (50): actionBadgeVariant(), actionLabel(), AuditLogRow(), ApplicationEditorProps, CollectionSelector(), CollectionSelectorProps, DateRangePickerProps, FileFilters() (+42 more)

### Community 7 - "collections/[id]/page.tsx"
Cohesion: 0.05
Nodes (66): AddMediaDialog(), CollectionDetailPage(), CollectionsPage(), FilesPage(), TrashPage(), AttachmentDialogProps, BulkActionsBar(), BulkActionsBarProps (+58 more)

### Community 8 - "card.tsx"
Cohesion: 0.06
Nodes (45): AccessibilitySettingsPage(), defaults, KEYS, parseBool(), FileItem, formatBytes(), NewFilePage(), defaultValues (+37 more)

### Community 9 - "cms-admin-types.ts"
Cohesion: 0.05
Nodes (48): DashboardLayout(), NAV_ITEMS, NavItem, CmsLoginPage(), FileHeader(), FileHeaderProps, formatBytes(), TrashHeader() (+40 more)

### Community 10 - "SystemUpdate"
Cohesion: 0.10
Nodes (5): SystemUpdate, BackupManager, RollbackManager, NonceAuthority, Illuminate\Contracts\Cache\Repository

### Community 11 - "BootstrapService"
Cohesion: 0.07
Nodes (7): BackendStagingPlan, BackendOperationPurpose, self, BootstrapManifest, BootstrapService, BackendOperationPurpose, self

### Community 13 - "system-updates/page.tsx"
Cohesion: 0.08
Nodes (44): AutoCheckBanner(), formatCheckedAt(), updateTone(), ActionName, formatDate(), formatMaybeNumber(), metaBool(), metaNumber() (+36 more)

### Community 14 - "cms-mappers.ts"
Cohesion: 0.07
Nodes (51): galleryFallbackImages, quickLinkFallbackImages, ApiApplication, ApiAuthor, ApiCaseStatistic, ApiGalleryItem, ApiHomepageResponse, ApiIntegrationRun (+43 more)

### Community 15 - "public-pages.tsx"
Cohesion: 0.05
Nodes (19): CaseStatisticsChart(), HomeTabs(), isExternalHref(), TopicCard(), MaklumatLightbox(), CardWrapper(), CaseTypeMetric, categoryLabel() (+11 more)

### Community 16 - "AdminAccess.php"
Cohesion: 0.12
Nodes (7): CutoverControl, BackedEnum, UnitEnum, BackedEnum, UnitEnum, SiteSettings, Filament\Pages\Page

### Community 17 - "Symfony\Component\HttpFoundation\Response"
Cohesion: 0.07
Nodes (13): ValidateApiCredentialsCommand, CutoverNonceProvenance, RequireAdminRole, SetCacheHeaders, StabilizeSessionForTesting, ValidateApiSignature, BackendProbe, ApiCredentials (+5 more)

### Community 18 - "cms-transport.ts"
Cohesion: 0.07
Nodes (33): getServerApiBase(), ApiAuthError, ApiContractError, ApiCredentialKind, ApiPayloadError, ApiRequestError, ApiServerError, ApiThrottledError (+25 more)

### Community 19 - "Filament\Tables\Table"
Cohesion: 0.07
Nodes (12): ApplicationsTable, AuditLogsTable, CaseStatisticsTable, GalleryItemsTable, MenusTable, PagesTable, PostsTable, SurveysTable (+4 more)

### Community 20 - "PathValidator"
Cohesion: 0.10
Nodes (8): FrontendStageValidator, self, PathValidator, MutationWindow, self, Closure, Throwable, RenameBoundary

### Community 21 - "Filament\Schemas\Schema"
Cohesion: 0.08
Nodes (11): ApplicationForm, AuditLogForm, CaseStatisticForm, GalleryItemForm, MenuForm, PageForm, PostForm, SurveyForm (+3 more)

### Community 22 - "Journal"
Cohesion: 0.10
Nodes (7): App\Services\Updater\V2\DirectoryRole, App\Services\Updater\V2\PostRenameAction, ControlPlaneException, Journal, JournalPhase, LifecycleStatus, SchemaRecoveryRequired

### Community 23 - "mysql-health-check.sh"
Cohesion: 0.10
Nodes (35): add_metric(), add_result(), check_connection_status(), check_database_exists(), check_database_size(), check_disk_space(), check_innodb_status(), check_replication_status() (+27 more)

### Community 24 - "Illuminate\Console\Command"
Cohesion: 0.07
Nodes (12): AnalyzeWordPressRest, AuditWordPressRestImport, BackupDatabase, CleanupTempDrafts, ImportWordPressContent, ImportWordPressRestContent, PublishScheduledPosts, PurgeExpiredTrash (+4 more)

### Community 25 - "SippSyncService"
Cohesion: 0.10
Nodes (6): SippSyncService, SippSyncSummary, SafeOutboundUrl, DOMElement, DOMNode, DOMXPath

### Community 26 - "RecoveryMarker"
Cohesion: 0.10
Nodes (5): AtomicFile, RecoveryMarker, TokenClaim, ClaimOutcome, TokenState

### Community 27 - "FrontendOperationService"
Cohesion: 0.15
Nodes (4): FrontendOperationService, Carbon, Illuminate\Contracts\Cache\Lock, PostRenameAction

### Community 28 - "cms-client.ts"
Cohesion: 0.10
Nodes (28): hitsByIp, POST(), rateLimited(), safePath(), safeReferer(), ApplicationsPage(), StaticTemplatePage(), PreviewPagePage() (+20 more)

### Community 29 - "run-full-scan.sh"
Cohesion: 0.11
Nodes (32): BLUE, BOLD, GREEN, log_error(), log_info(), log_section(), log_success(), log_warning() (+24 more)

### Community 30 - "rss-sidebar-widget.tsx"
Cohesion: 0.09
Nodes (24): SchedulePage(), JadwalSidangWidget(), ScheduleCardList(), ScheduleScreen(), formatDate(), RssSidebarWidget(), SidebarRssItem, SidebarRssItemRow() (+16 more)

### Community 31 - "secrets-scanner.sh"
Cohesion: 0.12
Nodes (31): add_finding(), BLUE, check_gitignore_coverage(), EXTRA_EXCLUDES, FINDINGS, GITIGNORE_ISSUES, GREEN, increment_severity() (+23 more)

### Community 32 - "env-validator.sh"
Cohesion: 0.11
Nodes (31): add_result(), ERRORS, GREEN, load_env_file(), log_error(), log_info(), log_warning(), main() (+23 more)

### Community 33 - "config-audit.sh"
Cohesion: 0.12
Nodes (31): add_result(), audit_apache_file(), audit_nginx_file(), audit_php_fpm_file(), audit_supervisor_file(), audit_systemd_file(), BLUE, check_apache_config() (+23 more)

### Community 34 - "menus/page.tsx"
Cohesion: 0.10
Nodes (26): buildParentOptions(), cn(), EMPTY_FORM, flattenMenuTree(), LocationFilter, MenusPage(), MenuWithDepth, SortableMenuItem() (+18 more)

### Community 35 - "mapPostDetailScreenData"
Cohesion: 0.14
Nodes (13): ArtikelDetailPage(), NewsDetailPage(), KegiatanDetailPage(), LelangDetailPage(), LiputanDetailPage(), PengumumanDetailPage(), PrestasiDetailPage(), PreviewPostPage() (+5 more)

### Community 36 - "wp-editor-api.ts"
Cohesion: 0.14
Nodes (23): slugify(), useWpEditorDocument(), createEmptyWpDocument(), loadWpEditorDocument(), mapAdminPostToWpDocument(), mapWpDocumentToPayload(), normalizeStatus(), previewWpEditorDocument() (+15 more)

### Community 37 - "StagePhase"
Cohesion: 0.14
Nodes (3): IdentityAssertions, Closure, StagePhase

### Community 38 - "mapHomeScreenData"
Cohesion: 0.11
Nodes (29): SearchPage(), StatisticsPage(), SearchScreen(), StatisticsScreen(), resolveBrowserMediaUrl(), resolveMediaUrl(), resolveServerMediaUrl(), getCaseStatistics() (+21 more)

### Community 39 - "types.ts"
Cohesion: 0.11
Nodes (28): calculateBackoffDelay(), checkEndpoint(), checkResponseTime(), fetchWithRetry(), generateFindingId(), resolveApiUrl(), resultToFinding(), runApiHealthScan() (+20 more)

### Community 40 - "Setting"
Cohesion: 0.10
Nodes (10): SyncRssFeeds, SyncSippSchedules, SyncSippStatistics, SyncYoutubeItems, Setting, IntegrationSettings, RssSyncService, YoutubeSyncService (+2 more)

### Community 41 - "wp-inline-toolbar.tsx"
Cohesion: 0.12
Nodes (25): commandIcon(), setBlockType(), getWpToolbarBlockType(), HeadingReadableEditor, WpToolbarBlockType, TableCommandButton(), TableInsertPicker(), TableToolbar() (+17 more)

### Community 42 - "FaultInjection"
Cohesion: 0.12
Nodes (4): FaultInjection, Closure, Throwable, VerifyPhase

### Community 43 - "AuditLogger"
Cohesion: 0.09
Nodes (9): LoginController, LogoutController, MeController, LoginRequest, AuditObserver, PostObserver, AppServiceProvider, AuditLogger (+1 more)

### Community 44 - "ControlRoot"
Cohesion: 0.13
Nodes (4): ControlRoot, self, self, self

### Community 45 - "LayoutMap"
Cohesion: 0.19
Nodes (3): LayoutMap, self, LayoutType

### Community 46 - "SchemaLifecycle"
Cohesion: 0.16
Nodes (5): Closure, Throwable, SchemaLifecycle, self, SchemaMigrationState

### Community 48 - "wp-editor-screen.tsx"
Cohesion: 0.11
Nodes (7): WpBlockCanvasHandle, WpEditorCanvas(), SidebarTab, WpEditorScreen(), WpEditorSidebar(), WpLiveEditorState, WpTitleField()

### Community 49 - "getPosts"
Cohesion: 0.17
Nodes (17): ArtikelPage(), NewsListingPage(), KegiatanPage(), ProcurementPage(), LiputanPage(), AnnouncementPage(), AchievementPage(), RelaasPage() (+9 more)

### Community 50 - "public-chrome.tsx"
Cohesion: 0.12
Nodes (20): AccessibilityControls(), AccessibilityControlsProps, DEFAULT_ACCESSIBILITY, DEFAULT_TTS, findReadableElement(), getInitialValue(), isIgnoredElement(), normalizeText() (+12 more)

### Community 51 - "wp-media-insert-dialog.tsx"
Cohesion: 0.16
Nodes (12): FRIENDLY_LABELS, GROUP_LABELS, ImageEditorModalProps, BlockSettings(), SidebarTab, WpSelectedBlock, Tabs(), TabsContent() (+4 more)

### Community 52 - "mapChromeViewModel"
Cohesion: 0.14
Nodes (18): ContactPage(), PublicLayout(), MaklumatPage(), HomePage(), StickyMenuPreviewPage(), PublicChrome(), ContactScreen(), HomeScreen() (+10 more)

### Community 53 - "VisitorStatsService"
Cohesion: 0.17
Nodes (4): RollupVisitorStats, Carbon, VisitorStatsService, Illuminate\Support\Carbon

### Community 55 - "image-settings.tsx"
Cohesion: 0.17
Nodes (17): buildSafeImageStyle(), cssLength(), IMAGE_ALIGNMENTS, IMAGE_ASPECT_RATIOS, IMAGE_OBJECT_POSITIONS, IMAGE_RADIUS_PRESETS, IMAGE_SIZE_PRESETS, ImageAlignment (+9 more)

### Community 57 - "Filament\Resources\Pages\EditRecord"
Cohesion: 0.14
Nodes (6): EditApplication, EditAuditLog, CreateCaseStatistic, EditCaseStatistic, EditPage, Filament\Resources\Pages\EditRecord

### Community 58 - "IntegrationRun"
Cohesion: 0.12
Nodes (7): IntegrationHealthWidget, AdminRssController, AdminSippScheduleController, RssItemResource, SippScheduleResource, IntegrationRun, Filament\Widgets\StatsOverviewWidget

### Community 60 - "serena_client.py"
Cohesion: 0.18
Nodes (15): call_tool(), extract_text(), initialize(), list_tools(), main(), List all serena tools., Call a serena tool by name., Pull readable text out of an MCP tool result. (+7 more)

### Community 64 - "bootstrap-v1.php"
Cohesion: 0.14
Nodes (5): copy_mutable_state(), journal_append(), make_atomic_file(), recursive_copy(), write_recovery_marker()

### Community 67 - "RollbackPhase"
Cohesion: 0.34
Nodes (3): Closure, Throwable, RollbackPhase

### Community 68 - "run-scan.ts"
Cohesion: 0.26
Nodes (14): collectSourceFiles(), countFindingsBySeverity(), extractFindings(), formatPrettyReport(), getProjectRoot(), main(), normalizeScanOrigin(), parseArgs() (+6 more)

### Community 69 - "wp-editor-state.ts"
Cohesion: 0.26
Nodes (13): BLOCK_TYPES, buildOutlineFromEditor(), buildOutlineFromTiptapJson(), filenameFromSrc(), getBlockLabel(), getLiveEditorState(), getNodeSize(), getNodeText() (+5 more)

### Community 70 - "AdminPanelProvider.php"
Cohesion: 0.18
Nodes (6): Login, AdminPanelProvider, Filament\Auth\Pages\Login, Filament\Panel, Filament\PanelProvider, Filament\Schemas\Components\Component

### Community 71 - "Survey"
Cohesion: 0.21
Nodes (4): CmsOverviewWidget, SurveyController, SurveyController, Survey

### Community 72 - "check-isr-manifest.mjs"
Cohesion: 0.14
Nodes (12): APP_PATHS, dynKeys, errors, INTENTIONAL_DYNAMIC, MANIFEST, notes, prerender, ROOT (+4 more)

### Community 73 - "useRotatingIndex"
Cohesion: 0.26
Nodes (9): ActionLink(), ApplicationCarousel(), isExternalHref(), InnovationBannerSlider(), isExternalHref(), isExternalHref(), SidebarInfoSlider(), useRotatingIndex() (+1 more)

### Community 74 - "Posts/PostResource.php"
Cohesion: 0.19
Nodes (3): CreatePost, EditPost, ListPosts

### Community 78 - ".parent"
Cohesion: 0.17
Nodes (4): Throwable, Throwable, SchemaCommandExecutionFailed, Throwable

### Community 79 - "RunSystemUpdate.php"
Cohesion: 0.38
Nodes (7): ImportWordPressMedia, RunSystemUpdate, Illuminate\Bus\Queueable, Illuminate\Contracts\Queue\ShouldQueue, Illuminate\Foundation\Bus\Dispatchable, Illuminate\Queue\InteractsWithQueue, Illuminate\Queue\SerializesModels

### Community 81 - "proxy.ts"
Cohesion: 0.26
Nodes (11): isServerApiConfigured(), applyMaintenanceNoStore(), applyPublicProxyNoStore(), checkMaintenance(), config, EXCLUDED_PREFIXES, healthCache, isCmsPath() (+3 more)

### Community 82 - "bundle-analyzer.ts"
Cohesion: 0.36
Nodes (11): analyzeChunkSizes(), collectChunksFromDirectory(), detectDeadCodePatterns(), formatBytes(), generateFindingId(), generateRecommendations(), getBuildDirectory(), getFileType() (+3 more)

### Community 83 - "security-scanner.ts"
Cohesion: 0.27
Nodes (11): checkCorsConfiguration(), checkNextJsSecurity(), checkPattern(), checkReactSecurityPatterns(), generateFindingId(), INSECURE_PATTERNS, mapToVulnerabilityType(), runSecurityScan() (+3 more)

### Community 84 - "Users/UserResource.php"
Cohesion: 0.22
Nodes (3): CreateUser, EditUser, ListUsers

### Community 86 - "setup-github-mcp.sh"
Cohesion: 0.45
Nodes (10): die(), do_check(), do_install(), do_remove(), ok(), read_git_token(), require_zcode_config(), setup-github-mcp.sh script (+2 more)

### Community 88 - "SurveyResource.php"
Cohesion: 0.24
Nodes (3): CreateSurvey, EditSurvey, ListSurveys

### Community 90 - "build-ledger.mjs"
Cohesion: 0.44
Nodes (8): BudgetExceededError, checkBudget(), createBudgetObserver(), ensureLedger(), getConfig(), main(), readLedger(), recordAttempt()

### Community 91 - "scan-secrets.mjs"
Cohesion: 0.36
Nodes (9): collectSecrets(), derivePatterns(), main(), IMPORTANT: This script NEVER prints the secret patterns or matched bytes, SCAN_DIRS, scanDirectory(), scanFile(), scanPackage() (+1 more)

### Community 92 - "wp-block-canvas.tsx"
Cohesion: 0.31
Nodes (8): normalizeImagePatch(), escapeHtml(), imageHtml(), WpBlockCanvas(), WpImage, WpTableCell, WpTableHeader, WpImageInsertValue

### Community 96 - "getBackendOrigin"
Cohesion: 0.33
Nodes (7): fetchStatus(), formatRelative(), StatusPage(), StatusResponse, StatusTile(), StatusTileProps, getBackendOrigin()

### Community 99 - "canonical-query.ts"
Cohesion: 0.36
Nodes (6): RFC-3986, canonicalizeQuery(), MalformedQueryError, percentDecode(), rawQueryFromPairs(), rfc3986EncodeUtf8()

### Community 100 - "app/layout.tsx"
Cohesion: 0.29
Nodes (5): lora, marcellus, metadata, sourceSans, Toaster()

### Community 102 - "check-client-boundary.mjs"
Cohesion: 0.29
Nodes (5): files, FORBIDDEN, hits, ROOT, STATIC_DIR

### Community 103 - "galeri/page.tsx"
Cohesion: 0.38
Nodes (6): GalleryPage(), GalleryScreen(), getGallery(), EMBED_HOSTS, mapGalleryScreenData(), safeRemoteUrl()

### Community 104 - "Application"
Cohesion: 0.16
Nodes (5): ApplicationResource, ApplicationController, DashboardController, SearchRequest, Application

### Community 106 - "AdminAccess"
Cohesion: 0.07
Nodes (11): CaseStatisticResource, UnitEnum, PageResource, UnitEnum, UnitEnum, PostResource, UnitEnum, SurveyResource (+3 more)

### Community 107 - "ImportRun"
Cohesion: 0.19
Nodes (4): ImportMapping, ImportRun, WordPressImporter, SimpleXMLElement

### Community 108 - "server.js"
Cohesion: 0.33
Nodes (5): dir, keepAliveTimeout, nextConfig, path, { startServer }

### Community 109 - "batch-rename-modal.tsx"
Cohesion: 0.47
Nodes (5): BatchRenameModal(), BatchRenameModalProps, bulkRenameFiles(), BulkRenameMode, BulkRenameResult

### Community 110 - "gallery-viewer.tsx"
Cohesion: 0.47
Nodes (5): GalleryCard(), GalleryViewer(), isVideo(), TabKey, TABS

### Community 111 - "iframe.tsx"
Cohesion: 0.60
Nodes (4): ALLOWED_EMBED_HOSTS, IframeComponent(), IframeExtension, isSafeEmbedSrc()

### Community 112 - "cpanel-preflight.sh"
Cohesion: 0.70
Nodes (4): fail(), ok(), cpanel-preflight.sh script, warn()

### Community 113 - "cpanel-split-packages.py"
Cohesion: 0.80
Nodes (4): compute_sha256(), main(), package_backend(), package_frontend()

### Community 114 - "build-ledger.d.mts"
Cohesion: 0.50
Nodes (3): BudgetExceededError, SignedAttemptObservation, SignedAttemptObserver

### Community 125 - "Filament\Resources\Pages\CreateRecord"
Cohesion: 0.14
Nodes (6): ApplicationResource, UnitEnum, CreateApplication, CreateAuditLog, CreatePage, Filament\Resources\Pages\CreateRecord

### Community 128 - "BackedEnum"
Cohesion: 0.10
Nodes (9): BackedEnum, ListApplications, AuditLogResource, UnitEnum, ListAuditLogs, ListCaseStatistics, ListPages, Filament\Resources\Pages\ListRecords (+1 more)

### Community 129 - "GalleryItemResource"
Cohesion: 0.15
Nodes (5): GalleryItemResource, UnitEnum, CreateGalleryItem, EditGalleryItem, ListGalleryItems

### Community 130 - "MenuResource"
Cohesion: 0.15
Nodes (5): MenuResource, UnitEnum, CreateMenu, EditMenu, ListMenus

### Community 138 - "Illuminate\Http\JsonResponse"
Cohesion: 0.06
Nodes (16): SyncPostGalleryAction, PageController, PostResource, PostResource, PostController, SystemUpdateController, HealthController, PageController (+8 more)

### Community 154 - "compilerOptions"
Cohesion: 0.07
Nodes (28): compilerOptions, allowJs, downlevelIteration, esModuleInterop, incremental, isolatedModules, jsx, lib (+20 more)

### Community 172 - "Illuminate\Database\Eloquent\Casts\Attribute"
Cohesion: 0.40
Nodes (3): Attribute, Attribute, Illuminate\Database\Eloquent\Casts\Attribute

### Community 179 - "components.json"
Cohesion: 0.11
Nodes (17): aliases, components, hooks, lib, ui, utils, iconLibrary, rsc (+9 more)

### Community 191 - "GalleryItem"
Cohesion: 0.11
Nodes (8): GalleryController, GalleryController, CollectionResource, MediaFileResource, GalleryItem, LikePattern, GalleryItemResource, Illuminate\Http\Resources\Json\AnonymousResourceCollection

### Community 192 - "Menu"
Cohesion: 0.15
Nodes (5): MenuController, HomepageController, Menu, HomepagePayload, MenuResource

### Community 210 - "ScanException"
Cohesion: 0.23
Nodes (3): self, ScanException, Exception

### Community 255 - "Illuminate\Database\Eloquent\Factories\Factory"
Cohesion: 0.06
Nodes (13): ApplicationFactory, CaseStatisticFactory, CollectionFactory, GalleryItemFactory, MediaFileFactory, MenuFactory, PostFactory, SettingFactory (+5 more)

### Community 449 - "api-config.ts"
Cohesion: 0.15
Nodes (9): backendOrigin(), contentSecurityPolicy(), nextConfig, BACKEND_ORIGIN, ApiConfigError, classifyMalformedUrl(), normalizeTrailingSlash(), normalizeUrl() (+1 more)

### Community 521 - "VersionChecker"
Cohesion: 0.17
Nodes (6): UpdaterAutoCheck, UpdaterCheckCommand, UpdaterException, VersionChecker, MalformedQueryException, RuntimeException

## Knowledge Gaps
- **279 isolated node(s):** `$schema`, `style`, `rsc`, `tsx`, `config` (+274 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **36 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `SystemUpdate` connect `SystemUpdate` to `Illuminate\Http\Request`, `RollbackPhase`, `Illuminate\Database\Eloquent\Model`, `StagePhase`, `OperationPersistence`, `Illuminate\Http\JsonResponse`, `BootstrapService`, `ReleaseInstaller`, `FaultInjection`, `AdminAccess.php`, `PathValidator`, `Journal`, `Illuminate\Console\Command`, `.handle`, `ReconcilePhase`, `FrontendOperationService`, `ExternalFlock`, `ActivatePhase`?**
  _High betweenness centrality (0.072) - this node is a cross-community bridge._
- **Why does `User` connect `User` to `Illuminate\Http\Request`, `Illuminate\Database\Eloquent\Model`, `AdminPanelProvider.php`, `SystemUpdate`, `AuditLogger`, `AdminAccess`, `ImportRun`, `WordPressRestImporter`, `AdminAccess.php`, `Illuminate\Database\Eloquent\Factories\Factory`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Why does `Post` connect `Illuminate\Http\JsonResponse` to `Menu`, `MediaFile`, `Illuminate\Http\Request`, `User`, `Illuminate\Database\Eloquent\Model`, `Survey`, `Application`, `AuditLogger`, `ImportRun`, `WordPressRestImporter`, `Illuminate\Console\Command`, `ImportAudit`, `Illuminate\Database\Eloquent\Factories\Factory`?**
  _High betweenness centrality (0.022) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `SystemUpdate` (e.g. with `.handle()` and `.handle()`) actually correct?**
  _`SystemUpdate` has 4 INFERRED edges - model-reasoned connections that need verification._
- **Are the 12 inferred relationships involving `Post` (e.g. with `.handle()` and `.handle()`) actually correct?**
  _`Post` has 12 INFERRED edges - model-reasoned connections that need verification._
- **What connects `$schema`, `style`, `rsc` to the rest of the system?**
  _279 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `cms-admin-client.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.03627450980392157 - nodes in this community are weakly interconnected._