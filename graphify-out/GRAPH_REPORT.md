# Graph Report - web-cms  (2026-08-12)

## Corpus Check
- 665 files · ~742,578 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 3836 nodes · 9612 edges · 229 communities (188 shown, 41 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 418 edges (avg confidence: 0.79)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `6db198e0`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- cms-admin-client.ts
- Illuminate\Http\JsonResponse
- cn
- Illuminate\Http\Request
- User
- Illuminate\Database\Eloquent\Model
- post-editor.tsx
- collections/[id]/page.tsx
- card.tsx
- cms-admin-types.ts
- SystemUpdate
- BootstrapService
- WordPressRestImporter
- system-updates/page.tsx
- cms-mappers.ts
- CutoverControl
- .http
- cms-transport.ts
- Filament\Tables\Table
- PathValidator
- Filament\Schemas\Schema
- Journal
- mysql-health-check.sh
- Illuminate\Console\Command
- SippHtmlParser
- RecoveryMarker
- FrontendOperationService
- cms-client.ts
- run-full-scan.sh
- rss-sidebar-widget.tsx
- secrets-scanner.sh
- env-validator.sh
- config-audit.sh
- advanced-filters.tsx
- public-pages.tsx
- useWpEditorDocument
- StagePhase
- mapHomeScreenData
- types.ts
- cache.php
- wp-inline-toolbar.tsx
- OperationPersistence
- Illuminate\Foundation\Http\FormRequest
- ControlRoot
- LayoutMap
- SchemaLifecycle
- ConfigurationValidator
- wp-editor-screen.tsx
- getPosts
- accessibility-controls.tsx
- wp-editor-sidebar.tsx
- public-chrome.tsx
- VisitorStatsService
- SecurityAuditService
- image-settings.tsx
- ReconcilePhase
- Filament\Resources\Pages\EditRecord
- MediaFile
- Collection
- serena_client.py
- .collect
- ExternalFlock
- WordPressImportContext
- bootstrap-v1.php
- DirectoryIdentity
- DependencyAuditService
- ImportRun
- run-scan.ts
- wp-editor-state.ts
- AdminPanelProvider.php
- Survey
- check-isr-manifest.mjs
- useRotatingIndex
- Posts/PostResource.php
- WordPressPostImporter
- ReleaseInstaller
- BackedEnum
- .parent
- RunSystemUpdate.php
- PackageManifestValidator
- proxy.ts
- bundle-analyzer.ts
- security-scanner.ts
- Filament\Resources\Resource
- BootstrapManifest
- setup-github-mcp.sh
- ProjectScanCommand
- SurveyResource
- ArtifactVerifier
- build-ledger.mjs
- scan-secrets.mjs
- wp-block-canvas.tsx
- WordPressImportController
- .__invoke
- ImportAudit
- getBackendOrigin
- BackendStagingPlan
- GalleryItemPolicy
- canonical-query.ts
- app/layout.tsx
- InventoryDigest
- check-client-boundary.mjs
- galeri/page.tsx
- Application
- PostPolicy
- AdminAccess
- WordPressImporter
- server.js
- button.tsx
- gallery-viewer.tsx
- iframe.tsx
- cpanel-preflight.sh
- cpanel-split-packages.py
- build-ledger.d.mts
- ApplicationPolicy
- ApplicationResource
- Filament\Resources\Pages\ListRecords
- Filament\Resources\Pages\CreateRecord
- MenuResource
- ScanFinding
- Post
- compilerOptions
- maintenance/layout.tsx
- tiptap-extension-resize-image.d.ts
- CaseStatisticPolicy
- components.json
- pre-commit
- cpanel-deploy.sh
- cpanel-package.sh
- preflight.sh
- GalleryItem
- Menu
- middleware
- CollectionPolicy
- SurveyPolicy
- ScanException
- FindingsLedger
- MenuPolicy
- LegacyInterop
- BackupDatabase
- aplikasi/page.tsx
- EnvFileParser
- Illuminate\Database\Eloquent\Factories\Factory
- ResizeObserverMock
- api-config.ts
- GitHubReleaseClient
- eslint.config.mjs
- next-env.d.ts

## God Nodes (most connected - your core abstractions)
1. `User` - 104 edges
2. `SystemUpdate` - 95 edges
3. `Post` - 79 edges
4. `cn()` - 76 edges
5. `Button()` - 74 edges
6. `Controller` - 71 edges
7. `MediaFile` - 66 edges
8. `adminRequest()` - 63 edges
9. `LayoutMap` - 57 edges
10. `FrontendOperationService` - 55 edges

## Surprising Connections (you probably didn't know these)
- `down()` --calls--> `Setting`  [INFERRED]
  backend/database/migrations/2026_05_19_081600_add_accessibility_tts_settings.php → backend/app/Models/Setting.php
- `up()` --calls--> `Setting`  [INFERRED]
  backend/database/migrations/2026_05_19_081600_add_accessibility_tts_settings.php → backend/app/Models/Setting.php
- `DashboardPage()` --calls--> `adminList()`  [EXTRACTED]
  frontend/src/app/cms/dashboard/page.tsx → frontend/src/lib/cms-admin-client.ts
- `QuickActionsDropdownProps` --references--> `AdminMediaFile`  [EXTRACTED]
  frontend/src/components/cms/quick-actions-dropdown.tsx → frontend/src/lib/cms-admin-types.ts
- `WpBlockCanvas()` --indirect_call--> `TableRow()`  [INFERRED]
  frontend/src/components/cms/wp-editor/wp-block-canvas.tsx → frontend/src/components/ui/table.tsx

## Import Cycles
- None detected.

## Communities (229 total, 41 thin omitted)

### Community 0 - "cms-admin-client.ts"
Cohesion: 0.05
Nodes (86): CollectionEditPage(), AddMediaDialog(), CollectionsPage(), FilesPage(), TrashPage(), RssFeedsPage(), SippSchedulesPage(), MONTH_NAMES (+78 more)

### Community 1 - "Illuminate\Http\JsonResponse"
Cohesion: 0.05
Nodes (27): App\Http\Controllers\Concerns\CachesPublicResponses, AdminVisitorController, AuditLogController, DashboardController, MediaFileController, Response, SystemUpdateController, UserController (+19 more)

### Community 2 - "cn"
Cohesion: 0.06
Nodes (71): ApplicationsPage(), actionBadgeVariant(), actionLabel(), AuditLogRow(), PagesPage(), STATUS_VARIANT, PostsPage(), STATUS_LABEL (+63 more)

### Community 3 - "Illuminate\Http\Request"
Cohesion: 0.04
Nodes (24): CutoverNonceController, AdminSippScheduleController, CaseStatisticController, UploadController, ApplicationController, CaseStatisticController, AuditLogResource, IntegrationRunResource (+16 more)

### Community 4 - "User"
Cohesion: 0.11
Nodes (7): User, MediaFilePolicy, UserPolicy, Filament\Models\Contracts\FilamentUser, Illuminate\Foundation\Auth\User, Illuminate\Notifications\Notifiable, Laravel\Sanctum\HasApiTokens

### Community 5 - "Illuminate\Database\Eloquent\Model"
Cohesion: 0.05
Nodes (14): IntegrationHealthWidget, AuditLog, VisitorStat, AuditObserver, DatabaseSeeder, Illuminate\Database\Console\Seeds\WithoutModelEvents, Illuminate\Database\Eloquent\Factories\HasFactory, Illuminate\Database\Eloquent\Model (+6 more)

### Community 6 - "post-editor.tsx"
Cohesion: 0.04
Nodes (67): buildParentOptions(), cn(), EMPTY_FORM, flattenMenuTree(), LocationFilter, MenusPage(), MenuWithDepth, SortableMenuItem() (+59 more)

### Community 7 - "collections/[id]/page.tsx"
Cohesion: 0.09
Nodes (38): CollectionDetailPage(), AttachmentDialogProps, CollectionCard(), CollectionGrid(), CreateCollectionModal(), FileDetailsPanel(), FileDetailsPanelProps, FileGridProps (+30 more)

### Community 8 - "card.tsx"
Cohesion: 0.06
Nodes (48): AccessibilitySettingsPage(), defaults, KEYS, parseBool(), FileItem, formatBytes(), NewFilePage(), defaultValues (+40 more)

### Community 9 - "cms-admin-types.ts"
Cohesion: 0.04
Nodes (60): extractYouTubeId(), GalleryPage(), MEDIA_TYPE_LABELS, MediaType, DashboardLayout(), NAV_ITEMS, NavItem, CmsLoginPage() (+52 more)

### Community 10 - "SystemUpdate"
Cohesion: 0.10
Nodes (5): SystemUpdate, BackupManager, RollbackManager, NonceAuthority, Illuminate\Contracts\Cache\Repository

### Community 11 - "BootstrapService"
Cohesion: 0.12
Nodes (3): BootstrapService, BackendOperationPurpose, TreeOps

### Community 13 - "system-updates/page.tsx"
Cohesion: 0.08
Nodes (44): AutoCheckBanner(), formatCheckedAt(), SystemUpdatesPage(), updateTone(), ActionName, formatDate(), formatMaybeNumber(), metaBool() (+36 more)

### Community 14 - "cms-mappers.ts"
Cohesion: 0.05
Nodes (55): isExternalHref(), TopicCard(), galleryFallbackImages, quickLinkFallbackImages, ApiApplication, ApiAuthor, ApiCaseStatistic, ApiGalleryItem (+47 more)

### Community 16 - "CutoverControl"
Cohesion: 0.13
Nodes (7): CutoverControl, BackedEnum, UnitEnum, BackedEnum, UnitEnum, SiteSettings, Filament\Pages\Page

### Community 17 - ".http"
Cohesion: 0.06
Nodes (16): ValidateApiCredentialsCommand, CutoverNonceProvenance, RequireAdminRole, SetCacheHeaders, StabilizeSessionForTesting, ValidateApiSignature, ArtifactDownloader, SmokeTester (+8 more)

### Community 18 - "cms-transport.ts"
Cohesion: 0.07
Nodes (33): getServerApiBase(), ApiAuthError, ApiContractError, ApiCredentialKind, ApiPayloadError, ApiRequestError, ApiServerError, ApiThrottledError (+25 more)

### Community 19 - "Filament\Tables\Table"
Cohesion: 0.07
Nodes (12): ApplicationsTable, AuditLogsTable, CaseStatisticsTable, GalleryItemsTable, MenusTable, PagesTable, PostsTable, SurveysTable (+4 more)

### Community 20 - "PathValidator"
Cohesion: 0.10
Nodes (6): self, FrontendStageValidator, self, PathValidator, MutationWindow, self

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
Cohesion: 0.09
Nodes (10): AnalyzeWordPressRest, AuditWordPressRestImport, CleanupTempDrafts, ImportWordPressContent, ImportWordPressRestContent, PublishScheduledPosts, PurgeExpiredTrash, PurgeVisitorData (+2 more)

### Community 25 - "SippHtmlParser"
Cohesion: 0.07
Nodes (10): SyncSippSchedules, SyncSippStatistics, SippHtmlParser, SippSyncCoordinator, SippScheduleParseResult, SippSyncService, SippSyncSummary, DOMElement (+2 more)

### Community 26 - "RecoveryMarker"
Cohesion: 0.11
Nodes (5): AtomicFile, RecoveryMarker, TokenClaim, ClaimOutcome, TokenState

### Community 27 - "FrontendOperationService"
Cohesion: 0.11
Nodes (6): FrontendOperationService, Carbon, LivenessProbe, StartVerifier, Illuminate\Contracts\Cache\Lock, PostRenameAction

### Community 28 - "cms-client.ts"
Cohesion: 0.13
Nodes (23): hitsByIp, POST(), rateLimited(), safePath(), safeReferer(), StaticTemplatePage(), PreviewPagePage(), PreviewPostPage() (+15 more)

### Community 29 - "run-full-scan.sh"
Cohesion: 0.11
Nodes (32): BLUE, BOLD, GREEN, log_error(), log_info(), log_section(), log_success(), log_warning() (+24 more)

### Community 30 - "rss-sidebar-widget.tsx"
Cohesion: 0.09
Nodes (22): SchedulePage(), JadwalSidangWidget(), formatDate(), RssSidebarWidget(), SidebarRssItem, SidebarRssItemRow(), SOURCE_COLORS, SOURCE_LABELS (+14 more)

### Community 31 - "secrets-scanner.sh"
Cohesion: 0.12
Nodes (31): add_finding(), BLUE, check_gitignore_coverage(), EXTRA_EXCLUDES, FINDINGS, GITIGNORE_ISSUES, GREEN, increment_severity() (+23 more)

### Community 32 - "env-validator.sh"
Cohesion: 0.11
Nodes (31): add_result(), ERRORS, GREEN, load_env_file(), log_error(), log_info(), log_warning(), main() (+23 more)

### Community 33 - "config-audit.sh"
Cohesion: 0.12
Nodes (31): add_result(), audit_apache_file(), audit_nginx_file(), audit_php_fpm_file(), audit_supervisor_file(), audit_systemd_file(), BLUE, check_apache_config() (+23 more)

### Community 34 - "advanced-filters.tsx"
Cohesion: 0.21
Nodes (10): AdvancedFiltersProps, CollectionCardProps, CollectionGridProps, DateRangePicker(), MultiSelect(), MultiSelectProps, SizeRangeSlider(), AdminCollection (+2 more)

### Community 35 - "public-pages.tsx"
Cohesion: 0.11
Nodes (11): ArtikelDetailPage(), NewsDetailPage(), KegiatanDetailPage(), LelangDetailPage(), LiputanDetailPage(), PengumumanDetailPage(), PrestasiDetailPage(), RelaasDetailPage() (+3 more)

### Community 36 - "useWpEditorDocument"
Cohesion: 0.25
Nodes (11): slugify(), useWpEditorDocument(), createEmptyWpDocument(), loadWpEditorDocument(), mapAdminPostToWpDocument(), mapWpDocumentToPayload(), normalizeStatus(), previewWpEditorDocument() (+3 more)

### Community 37 - "StagePhase"
Cohesion: 0.07
Nodes (9): ActivatePhase, Closure, IdentityAssertions, OperationContext, Closure, Throwable, RollbackPhase, Closure (+1 more)

### Community 38 - "mapHomeScreenData"
Cohesion: 0.13
Nodes (25): SearchPage(), StatisticsPage(), resolveBrowserMediaUrl(), getCaseStatistics(), searchPublicContent(), categoryLabel(), categoryRoute(), formatDate() (+17 more)

### Community 39 - "types.ts"
Cohesion: 0.12
Nodes (25): calculateBackoffDelay(), checkEndpoint(), checkResponseTime(), fetchWithRetry(), generateFindingId(), resolveApiUrl(), resultToFinding(), runApiHealthScan() (+17 more)

### Community 40 - "cache.php"
Cohesion: 0.05
Nodes (16): SyncRssFeeds, SyncYoutubeItems, AdminRssController, SettingController, HealthController, RssItemResource, IntegrationRun, RssItem (+8 more)

### Community 41 - "wp-inline-toolbar.tsx"
Cohesion: 0.12
Nodes (25): commandIcon(), setBlockType(), getWpToolbarBlockType(), HeadingReadableEditor, WpToolbarBlockType, TableCommandButton(), TableInsertPicker(), TableToolbar() (+17 more)

### Community 42 - "OperationPersistence"
Cohesion: 0.06
Nodes (9): FaultInjection, Closure, Throwable, ManifestReader, OperationPersistence, Closure, Throwable, RenameBoundary (+1 more)

### Community 43 - "Illuminate\Foundation\Http\FormRequest"
Cohesion: 0.07
Nodes (12): LoginController, BulkFavoriteRequest, BulkRenameRequest, BulkRestoreRequest, BulkTrashRequest, RenameMediaFileRequest, ReplaceMediaFileRequest, UpdateCollectionRequest (+4 more)

### Community 44 - "ControlRoot"
Cohesion: 0.14
Nodes (4): self, ControlRoot, self, self

### Community 45 - "LayoutMap"
Cohesion: 0.20
Nodes (3): LayoutMap, self, LayoutType

### Community 46 - "SchemaLifecycle"
Cohesion: 0.14
Nodes (5): Closure, Throwable, SchemaLifecycle, self, SchemaMigrationState

### Community 48 - "wp-editor-screen.tsx"
Cohesion: 0.10
Nodes (11): SidebarTab, WpEditorScreen(), WpEditorSidebar(), WpEditorTopbar(), WP_POST_CATEGORY_OPTIONS, WpContentType, WpDocumentPatch, WpEditorScreenProps (+3 more)

### Community 49 - "getPosts"
Cohesion: 0.22
Nodes (12): ArtikelPage(), NewsListingPage(), KegiatanPage(), ProcurementPage(), LiputanPage(), AnnouncementPage(), AchievementPage(), RelaasPage() (+4 more)

### Community 50 - "accessibility-controls.tsx"
Cohesion: 0.27
Nodes (10): AccessibilityControls(), AccessibilityControlsProps, DEFAULT_ACCESSIBILITY, DEFAULT_TTS, findReadableElement(), getInitialValue(), isIgnoredElement(), normalizeText() (+2 more)

### Community 51 - "wp-editor-sidebar.tsx"
Cohesion: 0.27
Nodes (8): BlockSettings(), SidebarTab, WpSelectedBlock, Tabs(), TabsContent(), TabsList(), tabsListVariants, TabsTrigger()

### Community 52 - "public-chrome.tsx"
Cohesion: 0.11
Nodes (21): ContactPage(), PublicLayout(), MaklumatPage(), HomePage(), StickyMenuPreviewPage(), isExternalHref(), isMenuItemActive(), MenuAnchor() (+13 more)

### Community 53 - "VisitorStatsService"
Cohesion: 0.17
Nodes (4): RollupVisitorStats, Carbon, VisitorStatsService, Illuminate\Support\Carbon

### Community 55 - "image-settings.tsx"
Cohesion: 0.14
Nodes (19): buildSafeImageStyle(), cssLength(), IMAGE_ALIGNMENTS, IMAGE_ASPECT_RATIOS, IMAGE_OBJECT_POSITIONS, IMAGE_RADIUS_PRESETS, IMAGE_SIZE_PRESETS, ImageAlignment (+11 more)

### Community 57 - "Filament\Resources\Pages\EditRecord"
Cohesion: 0.17
Nodes (5): EditAuditLog, EditGalleryItem, EditPage, EditUser, Filament\Resources\Pages\EditRecord

### Community 58 - "MediaFile"
Cohesion: 0.09
Nodes (5): MediaFile, MediaFileService, MediaUsageResolver, Illuminate\Http\UploadedFile, Illuminate\Support\Collection

### Community 59 - "Collection"
Cohesion: 0.13
Nodes (6): CollectionController, StoreCollectionRequest, CollectionResource, MediaFileResource, Collection, Illuminate\Http\Resources\Json\AnonymousResourceCollection

### Community 60 - "serena_client.py"
Cohesion: 0.18
Nodes (15): call_tool(), extract_text(), initialize(), list_tools(), main(), List all serena tools., Call a serena tool by name., Pull readable text out of an MCP tool result. (+7 more)

### Community 64 - "bootstrap-v1.php"
Cohesion: 0.14
Nodes (5): copy_mutable_state(), journal_append(), make_atomic_file(), recursive_copy(), write_recovery_marker()

### Community 67 - "ImportRun"
Cohesion: 0.21
Nodes (4): ImportMapping, ImportRun, Closure, WordPressMediaImporter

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
Cohesion: 0.16
Nodes (6): CmsOverviewWidget, SurveyController, SurveyController, PublicSurveyResource, Survey, Filament\Widgets\StatsOverviewWidget

### Community 72 - "check-isr-manifest.mjs"
Cohesion: 0.14
Nodes (12): APP_PATHS, dynKeys, errors, INTENTIONAL_DYNAMIC, MANIFEST, notes, prerender, ROOT (+4 more)

### Community 73 - "useRotatingIndex"
Cohesion: 0.26
Nodes (9): ActionLink(), ApplicationCarousel(), isExternalHref(), InnovationBannerSlider(), isExternalHref(), isExternalHref(), SidebarInfoSlider(), useRotatingIndex() (+1 more)

### Community 74 - "Posts/PostResource.php"
Cohesion: 0.19
Nodes (3): CreatePost, EditPost, ListPosts

### Community 77 - "BackedEnum"
Cohesion: 0.15
Nodes (5): BackedEnum, CaseStatisticResource, UnitEnum, CreateCaseStatistic, EditCaseStatistic

### Community 78 - ".parent"
Cohesion: 0.17
Nodes (4): Throwable, Throwable, SchemaCommandExecutionFailed, Throwable

### Community 79 - "RunSystemUpdate.php"
Cohesion: 0.24
Nodes (8): UpdaterInstallCommand, ImportWordPressMedia, RunSystemUpdate, Illuminate\Bus\Queueable, Illuminate\Contracts\Queue\ShouldQueue, Illuminate\Foundation\Bus\Dispatchable, Illuminate\Queue\InteractsWithQueue, Illuminate\Queue\SerializesModels

### Community 81 - "proxy.ts"
Cohesion: 0.26
Nodes (11): isServerApiConfigured(), applyMaintenanceNoStore(), applyPublicProxyNoStore(), checkMaintenance(), config, EXCLUDED_PREFIXES, healthCache, isCmsPath() (+3 more)

### Community 82 - "bundle-analyzer.ts"
Cohesion: 0.36
Nodes (11): analyzeChunkSizes(), collectChunksFromDirectory(), detectDeadCodePatterns(), formatBytes(), generateFindingId(), generateRecommendations(), getBuildDirectory(), getFileType() (+3 more)

### Community 83 - "security-scanner.ts"
Cohesion: 0.20
Nodes (14): checkCorsConfiguration(), checkNextJsSecurity(), checkPattern(), checkReactSecurityPatterns(), generateFindingId(), INSECURE_PATTERNS, mapToVulnerabilityType(), runSecurityScan() (+6 more)

### Community 84 - "Filament\Resources\Resource"
Cohesion: 0.15
Nodes (5): CreateUser, ListUsers, UnitEnum, UserResource, Filament\Resources\Resource

### Community 86 - "setup-github-mcp.sh"
Cohesion: 0.45
Nodes (10): die(), do_check(), do_install(), do_remove(), ok(), read_git_token(), require_zcode_config(), setup-github-mcp.sh script (+2 more)

### Community 88 - "SurveyResource"
Cohesion: 0.13
Nodes (5): CreateSurvey, EditSurvey, ListSurveys, UnitEnum, SurveyResource

### Community 90 - "build-ledger.mjs"
Cohesion: 0.44
Nodes (8): BudgetExceededError, checkBudget(), createBudgetObserver(), ensureLedger(), getConfig(), main(), readLedger(), recordAttempt()

### Community 91 - "scan-secrets.mjs"
Cohesion: 0.36
Nodes (9): collectSecrets(), derivePatterns(), main(), IMPORTANT: This script NEVER prints the secret patterns or matched bytes, SCAN_DIRS, scanDirectory(), scanFile(), scanPackage() (+1 more)

### Community 92 - "wp-block-canvas.tsx"
Cohesion: 0.21
Nodes (11): escapeHtml(), imageHtml(), WpBlockCanvas(), WpBlockCanvasHandle, WpImage, WpTableCell, WpTableHeader, WpEditorCanvas() (+3 more)

### Community 96 - "getBackendOrigin"
Cohesion: 0.33
Nodes (7): fetchStatus(), formatRelative(), StatusPage(), StatusResponse, StatusTile(), StatusTileProps, getBackendOrigin()

### Community 97 - "BackendStagingPlan"
Cohesion: 0.29
Nodes (3): BackendStagingPlan, BackendOperationPurpose, self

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
Cohesion: 0.47
Nodes (5): GalleryPage(), getGallery(), EMBED_HOSTS, mapGalleryScreenData(), safeRemoteUrl()

### Community 104 - "Application"
Cohesion: 0.16
Nodes (6): ApplicationResource, ApplicationController, ApplicationResource, Application, AppServiceProvider, Illuminate\Support\ServiceProvider

### Community 106 - "AdminAccess"
Cohesion: 0.11
Nodes (7): GalleryItemResource, UnitEnum, PageResource, UnitEnum, UnitEnum, PostResource, AdminAccess

### Community 108 - "server.js"
Cohesion: 0.33
Nodes (5): dir, keepAliveTimeout, nextConfig, path, { startServer }

### Community 109 - "button.tsx"
Cohesion: 0.08
Nodes (40): BatchRenameModal(), BatchRenameModalProps, DateRangePickerProps, MsOfficeCleanup, FileFilters(), FileFiltersProps, TYPE_FILTERS, GalleryBatchUploadPage() (+32 more)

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

### Community 125 - "ApplicationResource"
Cohesion: 0.15
Nodes (5): ApplicationResource, UnitEnum, CreateApplication, EditApplication, ListApplications

### Community 128 - "Filament\Resources\Pages\ListRecords"
Cohesion: 0.12
Nodes (6): AuditLogResource, UnitEnum, ListAuditLogs, ListCaseStatistics, ListGalleryItems, Filament\Resources\Pages\ListRecords

### Community 129 - "Filament\Resources\Pages\CreateRecord"
Cohesion: 0.19
Nodes (5): CreateAuditLog, CreateGalleryItem, CreatePage, ListPages, Filament\Resources\Pages\CreateRecord

### Community 130 - "MenuResource"
Cohesion: 0.15
Nodes (5): MenuResource, UnitEnum, CreateMenu, EditMenu, ListMenus

### Community 133 - "ScanFinding"
Cohesion: 0.06
Nodes (7): Attribute, self, ScanFinding, Attribute, ScanResult, ReportGeneratorService, Illuminate\Database\Eloquent\Casts\Attribute

### Community 138 - "Post"
Cohesion: 0.06
Nodes (14): SyncPostGalleryAction, PageController, PostResource, PostResource, PostController, StorePostRequest, UpdatePostRequest, PostMediaResource (+6 more)

### Community 154 - "compilerOptions"
Cohesion: 0.07
Nodes (28): compilerOptions, allowJs, downlevelIteration, esModuleInterop, incremental, isolatedModules, jsx, lib (+20 more)

### Community 179 - "components.json"
Cohesion: 0.11
Nodes (17): aliases, components, hooks, lib, ui, utils, iconLibrary, rsc (+9 more)

### Community 191 - "GalleryItem"
Cohesion: 0.17
Nodes (4): GalleryController, GalleryItemResource, GalleryItem, GalleryItemResource

### Community 192 - "Menu"
Cohesion: 0.13
Nodes (6): MenuController, NavigationController, MenuResource, Menu, HomepagePayload, MenuResource

### Community 210 - "ScanException"
Cohesion: 0.23
Nodes (3): self, ScanException, Exception

### Community 215 - "aplikasi/page.tsx"
Cohesion: 0.60
Nodes (4): ApplicationsPage(), getApplications(), mapApplicationListItem(), mapApplicationsScreenData()

### Community 255 - "Illuminate\Database\Eloquent\Factories\Factory"
Cohesion: 0.06
Nodes (13): ApplicationFactory, CaseStatisticFactory, CollectionFactory, GalleryItemFactory, MediaFileFactory, MenuFactory, PostFactory, SettingFactory (+5 more)

### Community 449 - "api-config.ts"
Cohesion: 0.13
Nodes (11): backendOrigin(), contentSecurityPolicy(), nextConfig, BACKEND_ORIGIN, ApiConfigError, classifyMalformedUrl(), normalizeTrailingSlash(), normalizeUrl() (+3 more)

### Community 521 - "GitHubReleaseClient"
Cohesion: 0.13
Nodes (7): UpdaterAutoCheck, UpdaterCheckCommand, GitHubReleaseClient, UpdaterException, VersionChecker, MalformedQueryException, RuntimeException

## Knowledge Gaps
- **277 isolated node(s):** `$schema`, `style`, `rsc`, `tsx`, `config` (+272 more)
  These have ≤1 connection - possible missing edges or undocumented components.
- **41 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `SystemUpdate` connect `SystemUpdate` to `Illuminate\Http\JsonResponse`, `Illuminate\Database\Eloquent\Model`, `StagePhase`, `OperationPersistence`, `BootstrapService`, `ReleaseInstaller`, `SchemaLifecycle`, `RunSystemUpdate.php`, `CutoverControl`, `LegacyInterop`, `Journal`, `ReconcilePhase`, `FrontendOperationService`?**
  _High betweenness centrality (0.077) - this node is a cross-community bridge._
- **Why does `User` connect `User` to `Illuminate\Http\JsonResponse`, `Illuminate\Database\Eloquent\Model`, `SystemUpdate`, `WordPressRestImporter`, `CutoverControl`, `cache.php`, `CaseStatisticPolicy`, `Menu`, `ImportRun`, `AdminPanelProvider.php`, `CollectionPolicy`, `SurveyPolicy`, `MenuPolicy`, `GalleryItemPolicy`, `Application`, `PostPolicy`, `AdminAccess`, `WordPressImporter`, `ApplicationPolicy`, `Illuminate\Database\Eloquent\Factories\Factory`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._
- **Why does `FrontendOperationService` connect `FrontendOperationService` to `DirectoryIdentity`, `Illuminate\Http\Request`, `StagePhase`, `OperationPersistence`, `ReleaseInstaller`, `ControlRoot`, `LayoutMap`, `PathValidator`, `VisitorStatsService`, `Journal`, `ReconcilePhase`, `RecoveryMarker`, `ExternalFlock`?**
  _High betweenness centrality (0.019) - this node is a cross-community bridge._
- **Are the 8 inferred relationships involving `User` (e.g. with `.boot()` and `.downloadFeaturedMedia()`) actually correct?**
  _`User` has 8 INFERRED edges - model-reasoned connections that need verification._
- **Are the 4 inferred relationships involving `SystemUpdate` (e.g. with `.handle()` and `.handle()`) actually correct?**
  _`SystemUpdate` has 4 INFERRED edges - model-reasoned connections that need verification._
- **Are the 12 inferred relationships involving `Post` (e.g. with `.handle()` and `.handle()`) actually correct?**
  _`Post` has 12 INFERRED edges - model-reasoned connections that need verification._
- **What connects `$schema`, `style`, `rsc` to the rest of the system?**
  _277 weakly-connected nodes found - possible documentation gaps or missing edges._