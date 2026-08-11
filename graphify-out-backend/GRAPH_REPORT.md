# Graph Report - backend  (2026-08-11)

## Corpus Check
- 346 files · ~116,523 words
- Verdict: corpus is large enough that graph structure adds value.

## Summary
- 2038 nodes · 4917 edges · 145 communities (119 shown, 26 thin omitted)
- Extraction: 92% EXTRACTED · 8% INFERRED · 0% AMBIGUOUS · INFERRED: 375 edges (avg confidence: 0.8)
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
- Community 69
- Community 70
- Community 71
- Community 72
- Community 73
- Community 74

## God Nodes (most connected - your core abstractions)
1. `FrontendOperationService` - 121 edges
2. `SystemUpdate` - 80 edges
3. `Post` - 79 edges
4. `Controller` - 71 edges
5. `User` - 67 edges
6. `WordPressRestImporter` - 65 edges
7. `MediaFile` - 56 edges
8. `AdminAccess` - 48 edges
9. `NonceAuthority` - 41 edges
10. `BootstrapService` - 37 edges

## Surprising Connections (you probably didn't know these)
- `down()` --calls--> `Setting`  [INFERRED]
  database/migrations/2026_05_19_081600_add_accessibility_tts_settings.php → app/Models/Setting.php
- `up()` --calls--> `Setting`  [INFERRED]
  database/migrations/2026_05_19_081600_add_accessibility_tts_settings.php → app/Models/Setting.php
- `CutoverControl` --references--> `SystemUpdate`  [EXTRACTED]
  app/Filament/Pages/CutoverControl.php → app/Models/SystemUpdate.php
- `CutoverNonceController` --inherits--> `Controller`  [EXTRACTED]
  app/Http/Controllers/Admin/CutoverNonceController.php → app/Http/Controllers/Controller.php
- `AdminRssController` --inherits--> `Controller`  [EXTRACTED]
  app/Http/Controllers/Api/V1/Admin/AdminRssController.php → app/Http/Controllers/Controller.php

## Import Cycles
- None detected.

## Communities (145 total, 26 thin omitted)

### Community 0 - "Community 0"
Cohesion: 0.05
Nodes (11): LogoutController, ImportMapping, ImportRun, SmokeTester, BackendProbe, CanonicalQuery, WordPressImporter, WordPressRestImporter (+3 more)

### Community 1 - "Community 1"
Cohesion: 0.06
Nodes (21): CmsOverviewWidget, IntegrationHealthWidget, Application, CaseStatistic, IntegrationRun, RssItem, SippSchedule, Survey (+13 more)

### Community 2 - "Community 2"
Cohesion: 0.06
Nodes (9): self, ScanException, StatusController, DatabaseHealthService, DependencyAuditService, InventoryDigest, ImportAudit, Exception (+1 more)

### Community 3 - "Community 3"
Cohesion: 0.06
Nodes (8): FrontendStageValidator, LayoutMap, self, LivenessProbe, self, PathValidator, StartVerifier, LayoutType

### Community 4 - "Community 4"
Cohesion: 0.07
Nodes (13): SyncPostGalleryAction, PageController, PostResource, PostResource, PostController, StorePostRequest, UpdatePostRequest, PostMediaResource (+5 more)

### Community 5 - "Community 5"
Cohesion: 0.05
Nodes (15): ApplicationResource, UnitEnum, CaseStatisticResource, UnitEnum, GalleryItemResource, UnitEnum, MenuResource, UnitEnum (+7 more)

### Community 6 - "Community 6"
Cohesion: 0.07
Nodes (13): ImportWordPressMedia, RunSystemUpdate, ArtifactDownloader, ArtifactVerifier, ReleaseInstaller, LifecycleStatus, PackageManifestValidator, Illuminate\Bus\Queueable (+5 more)

### Community 7 - "Community 7"
Cohesion: 0.06
Nodes (17): DashboardController, ApplicationController, GalleryController, HealthController, HomepageController, JadwalSidangController, NavigationController, PageController (+9 more)

### Community 8 - "Community 8"
Cohesion: 0.07
Nodes (13): ApplicationForm, AuditLogResource, UnitEnum, AuditLogForm, CaseStatisticForm, GalleryItemForm, MenuForm, SurveyForm (+5 more)

### Community 9 - "Community 9"
Cohesion: 0.06
Nodes (7): Attribute, self, ScanFinding, Attribute, ScanResult, ReportGeneratorService, Illuminate\Database\Eloquent\Casts\Attribute

### Community 10 - "Community 10"
Cohesion: 0.08
Nodes (13): AdminRssController, AdminSippScheduleController, UploadController, ApplicationResource, AuditLogResource, CollectionResource, IntegrationRunResource, MenuResource (+5 more)

### Community 11 - "Community 11"
Cohesion: 0.07
Nodes (10): AdminVisitorController, CaseStatisticController, CollectionController, SystemUpdateController, UserController, LoginController, MeController, CaseStatisticController (+2 more)

### Community 12 - "Community 12"
Cohesion: 0.06
Nodes (13): BulkFavoriteRequest, BulkRenameRequest, BulkRestoreRequest, BulkTrashRequest, RenameMediaFileRequest, ReplaceMediaFileRequest, StoreCollectionRequest, UpdateCollectionRequest (+5 more)

### Community 13 - "Community 13"
Cohesion: 0.08
Nodes (10): ApplicationsTable, AuditLogsTable, CaseStatisticsTable, GalleryItemsTable, MenusTable, PagesTable, PostsTable, SurveysTable (+2 more)

### Community 14 - "Community 14"
Cohesion: 0.14
Nodes (4): FrontendOperationService, Carbon, Throwable, PostRenameAction

### Community 17 - "Community 17"
Cohesion: 0.07
Nodes (7): RecentAuditLogsWidget, AuditLog, AuditObserver, AuditLogger, Filament\Widgets\TableWidget, Illuminate\Database\Eloquent\Relations\BelongsTo, Illuminate\Database\Eloquent\Relations\BelongsToMany

### Community 18 - "Community 18"
Cohesion: 0.12
Nodes (3): MediaFileController, Response, MediaFile

### Community 19 - "Community 19"
Cohesion: 0.14
Nodes (3): SecurityAuditService, MediaUsageResolver, Illuminate\Support\Collection

### Community 20 - "Community 20"
Cohesion: 0.12
Nodes (5): self, ControlRoot, self, self, self

### Community 21 - "Community 21"
Cohesion: 0.15
Nodes (5): Closure, Throwable, SchemaLifecycle, self, SchemaMigrationState

### Community 22 - "Community 22"
Cohesion: 0.12
Nodes (3): SystemUpdate, BackupManager, Illuminate\Contracts\Cache\Lock

### Community 23 - "Community 23"
Cohesion: 0.10
Nodes (10): ApplicationFactory, CaseStatisticFactory, GalleryItemFactory, MediaFileFactory, MenuFactory, PostFactory, SettingFactory, SurveyFactory (+2 more)

### Community 24 - "Community 24"
Cohesion: 0.11
Nodes (4): BackendStagingPlan, BackendOperationPurpose, self, BootstrapManifest

### Community 26 - "Community 26"
Cohesion: 0.13
Nodes (4): User, MediaFilePolicy, PostPolicy, Illuminate\Foundation\Auth\User

### Community 27 - "Community 27"
Cohesion: 0.11
Nodes (9): AnalyzeWordPressRest, CleanupTempDrafts, ImportWordPressContent, ImportWordPressRestContent, PublishScheduledPosts, PurgeExpiredTrash, PurgeVisitorData, UpdaterInstallCommand (+1 more)

### Community 28 - "Community 28"
Cohesion: 0.15
Nodes (8): CutoverNonceProvenance, RequireAdminRole, SetCacheHeaders, StabilizeSessionForTesting, ValidateApiSignature, Closure, Illuminate\Foundation\Application, Symfony\Component\HttpFoundation\Response

### Community 31 - "Community 31"
Cohesion: 0.17
Nodes (4): SippSyncService, DOMElement, DOMNode, DOMXPath

### Community 32 - "Community 32"
Cohesion: 0.17
Nodes (4): RollupVisitorStats, Carbon, VisitorStatsService, Illuminate\Support\Carbon

### Community 33 - "Community 33"
Cohesion: 0.11
Nodes (4): CutoverNonceController, AuditLogController, SurveyController, Illuminate\Http\Response

### Community 34 - "Community 34"
Cohesion: 0.16
Nodes (6): GalleryController, GalleryItemResource, MediaFileResource, LikePattern, GalleryItemResource, Illuminate\Http\Resources\Json\AnonymousResourceCollection

### Community 35 - "Community 35"
Cohesion: 0.12
Nodes (5): PageForm, UnitEnum, PostResource, PostForm, RichEditorToolbar

### Community 36 - "Community 36"
Cohesion: 0.17
Nodes (4): MenuController, Menu, HomepagePayload, MenuResource

### Community 38 - "Community 38"
Cohesion: 0.14
Nodes (7): EditApplication, EditAuditLog, EditCaseStatistic, EditGalleryItem, EditMenu, EditSurvey, Filament\Resources\Pages\EditRecord

### Community 39 - "Community 39"
Cohesion: 0.14
Nodes (7): ListApplications, ListAuditLogs, ListGalleryItems, ListMenus, ListSurveys, ListUsers, Filament\Resources\Pages\ListRecords

### Community 40 - "Community 40"
Cohesion: 0.15
Nodes (7): CreateApplication, CreateAuditLog, CreateGalleryItem, CreateMenu, CreatePage, CreateSurvey, Filament\Resources\Pages\CreateRecord

### Community 42 - "Community 42"
Cohesion: 0.13
Nodes (9): UpdaterException, ControlPlaneException, Throwable, Throwable, SchemaCommandExecutionFailed, Throwable, SchemaRecoveryRequired, MalformedQueryException (+1 more)

### Community 43 - "Community 43"
Cohesion: 0.13
Nodes (3): FaultInjection, Closure, Throwable

### Community 44 - "Community 44"
Cohesion: 0.14
Nodes (5): copy_mutable_state(), journal_append(), make_atomic_file(), recursive_copy(), write_recovery_marker()

### Community 47 - "Community 47"
Cohesion: 0.28
Nodes (3): TokenClaim, ClaimOutcome, TokenState

### Community 48 - "Community 48"
Cohesion: 0.18
Nodes (6): Login, AdminPanelProvider, Filament\Auth\Pages\Login, Filament\Panel, Filament\PanelProvider, Filament\Schemas\Components\Component

### Community 49 - "Community 49"
Cohesion: 0.14
Nodes (5): CollectionFactory, Filament\Models\Contracts\FilamentUser, Illuminate\Database\Eloquent\Relations\HasMany, Illuminate\Notifications\Notifiable, Laravel\Sanctum\HasApiTokens

### Community 50 - "Community 50"
Cohesion: 0.18
Nodes (3): CreatePost, EditPost, ListPosts

### Community 52 - "Community 52"
Cohesion: 0.22
Nodes (3): SyncRssFeeds, RssSyncService, SafeOutboundUrl

### Community 53 - "Community 53"
Cohesion: 0.25
Nodes (3): UpdaterAutoCheck, UpdaterCheckCommand, VersionChecker

### Community 56 - "Community 56"
Cohesion: 0.29
Nodes (4): Setting, IntegrationSettings, down(), up()

### Community 62 - "Community 62"
Cohesion: 0.29
Nodes (3): CutoverControl, BackedEnum, UnitEnum

### Community 63 - "Community 63"
Cohesion: 0.29
Nodes (3): BackedEnum, UnitEnum, SiteSettings

## Knowledge Gaps
- **26 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `SystemUpdate` connect `Community 22` to `Community 1`, `Community 68`, `Community 6`, `Community 7`, `Community 8`, `Community 11`, `Community 46`, `Community 14`, `Community 16`, `Community 17`, `Community 21`, `Community 30`, `Community 25`, `Community 27`, `Community 29`, `Community 62`?**
  _High betweenness centrality (0.184) - this node is a cross-community bridge._
- **Why does `FrontendOperationService` connect `Community 14` to `Community 32`, `Community 33`, `Community 3`, `Community 37`, `Community 45`, `Community 51`, `Community 20`, `Community 21`, `Community 22`, `Community 57`, `Community 29`, `Community 30`?**
  _High betweenness centrality (0.136) - this node is a cross-community bridge._
- **Why does `User` connect `Community 26` to `Community 0`, `Community 1`, `Community 5`, `Community 8`, `Community 41`, `Community 10`, `Community 11`, `Community 48`, `Community 49`, `Community 16`, `Community 54`, `Community 23`?**
  _High betweenness centrality (0.044) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `FrontendOperationService` (e.g. with `.activate()` and `.cutover()`) actually correct?**
  _`FrontendOperationService` has 6 INFERRED edges - model-reasoned connections that need verification._
- **Are the 4 inferred relationships involving `SystemUpdate` (e.g. with `.handle()` and `.handle()`) actually correct?**
  _`SystemUpdate` has 4 INFERRED edges - model-reasoned connections that need verification._
- **Are the 12 inferred relationships involving `Post` (e.g. with `.handle()` and `.handle()`) actually correct?**
  _`Post` has 12 INFERRED edges - model-reasoned connections that need verification._
- **Should `Community 0` be split into smaller, more focused modules?**
  _Cohesion score 0.05241228070175439 - nodes in this community are weakly interconnected._