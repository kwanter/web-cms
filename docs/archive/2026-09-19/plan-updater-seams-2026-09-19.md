# Updater Package Seams (sever App\ coupling) — Implementation Plan

> **For agentic workers:** REQUIRED: Use subagent-per-task execution (recommended) or the plans skill execute mode, task-by-task. Steps use checkbox (`- [ ]`) syntax.

**Goal:** Finish ADR-001's own next-step #1 — sever the updater package's remaining `App\` dependencies behind ports (persistence, operator identity, request signing), so `packages/updater` is installable/testable without the host app, while every existing test stays green throughout.

**Architecture:** Introduce `WebCms\Updater\Contracts\*` interfaces; the app side implements them (`App\Models\SystemUpdate implements SystemUpdateRecord`, `App\Repositories\EloquentSystemUpdateRepository`, `App\Support\Updater\*` adapters). Package internals migrate from static Eloquent calls (`SystemUpdate::query()`) and direct property access to the ports. `NonceProvenance` (today an app class imported *into* the package) moves into the package. A new `UpdaterServiceProvider` binds defaults; `AppServiceProvider` overrides with app implementations. Package edits require `composer reinstall web-cms/updater` before backend tests see them (path repo is `symlink: false`).

**Tech Stack:** PHP 8.3, Laravel 12, PHPUnit 11, composer path repository.

**Sources:** Audit 2026-09-19 (P6 deep-dive: 18 `use App\` imports across 14 files; SystemUpdate usage surface; User needs; BackendProbe flow; interface sketch; wiring constraints). ADR-001 next-step #1 sanctions this work.

## Global Constraints

- **Sealed subsystem discipline (ADR-001):** behavior-preserving only — no feature changes, no opportunistic refactors. Every task ends with the updater suites green.
- Package edits are invisible to tests until `cd backend && composer reinstall web-cms/updater` (path repo, `symlink: false`; plain `composer reinstall web-cms/updater` silently leaves vendor stale when the dev version is unchanged — see Task 1 handoff). Run it after ANY `packages/updater` change, before `php artisan test`. Leave `composer.lock` unstaged (its dev-version string churns with the branch name).
- Tests: `cd backend && php artisan test --filter=Updater` (plus `tests/Unit/Updater`); full gate `composer test` at the final task. `php` may not be on PATH — use `/opt/homebrew/bin/php`.
- **LOC ratchet:** `backend/tests/Unit/Updater/UpdaterLocRatchetTest.php` caps `packages/updater/src` at 12,340. This refactor ADDS LOC (contracts/adapters). Raise the baseline in the documented style (baseline history entry with justification), do not delete the ratchet.
- CI coverage source still excludes the package; do not change that here.
- `UPDATER_ENABLED=false` in phpunit.xml — integration paths stay gated.
- Branch: `feature/updater-seams-2026-09-19` off `master`; five unmerged sibling branches are independent — do not touch them.
- Conventional commits; stage specific files only; never touch `.opencode.json`.

## Pre-flight facts (verified 2026-09-19)

- `use App\` imports (18 across 14 files): `App\Models\SystemUpdate` ×13 files (`ReleaseInstaller`, `V2/{BackendProbe? no,BootstrapService,ControlPlaneException,FrontendOperationService,NonceAuthority}`, all six `V2/Phases/*` + `V2/Phases/{OperationContext,OperationPersistence,ManifestReader,RenameBoundary,VerifyPhase,ReconcilePhase,StagePhase}`); `App\Models\User` ×2 (`NonceAuthority`, `ControlPlaneException` docblocks); `App\Http\Middleware\ValidateApiSignature` + `App\Support\ApiSignature\CanonicalQuery` (`BackendProbe`); `App\Support\Updater\NonceProvenance` (`NonceAuthority:9` — inverted dependency).
- `SystemUpdate` usage surface: static queries at `OperationPersistence:46` (`find`), `:113` (`lockForUpdate`), `BootstrapService:963` (`existsWithStatusIn`), `ReconcilePhase:560-589` (`completedLatest` scan). Record reads: `id`, `status` (~30 sites), `version`, `from_version`, `checksum`, `artifact_path`, `getAttribute('manifest')`. Writes: `forceFill([...])->save()` for `status`/`manifest`/`error`/`finished_at`/`artifact_path`/`checksum`. `appendLog(string, array)` exists on the model (`SystemUpdate.php:29`).
- `User` needs: `id`, `is_active` (bool cast), `isAdminIt()` (`backend/app/Models/User.php:93-96`). No other fields/relations.
- `BackendProbe` (`V2/BackendProbe.php`): `probe()` builds legacy + build-v1 headers by hand (`:65-100`), calls `CanonicalQuery::canonicalize` (`:85`), uses `ValidateApiSignature::KEY_ID_BUILD_V1` (`:88,96`); instantiated hardcoded at `ActivatePhase:101` (`new BackendProbe`). `MalformedQueryException` (app) escapes uncaught.
- Composition today: no package service provider; static `fromConfig()` factories (`BootstrapService:42`, `FrontendOperationService:175`, `ControlRoot:38`, `LayoutMap`) plus `new` sites (`ManifestReader` `FrontendOperationService:59`, `OperationPersistence` `:61`, `NonceAuthority` `:925`, `new BackendProbe` `ActivatePhase:101`).
- `NonceProvenance` (app): `validateProvenance(Request, ?string): array` (`backend/app/Support/Updater/NonceProvenance.php:54`), called statically from `NonceAuthority:531`; throws package `ControlPlaneException`.
- Sandbox: `HasV2FrontendSandbox::makeUpdate()` returns a real `App\Models\SystemUpdate` — keeping the model implementing the record interface is what preserves the 11 updater test files.
- Model-method pitfall to regression-test: adding methods named like attributes (`status()`, `version()`, `id()`) must not break property access (`$model->status`) — Laravel resolves existing attributes before methods, but this MUST be pinned by a test.

## File Structure

- Create: `packages/updater/src/Contracts/SystemUpdateRecord.php`
- Create: `packages/updater/src/Contracts/SystemUpdateRepository.php`
- Create: `packages/updater/src/Contracts/OperatorIdentity.php` + `OperatorResolver.php`
- Create: `packages/updater/src/Contracts/RequestSigner.php`
- Create: `packages/updater/src/UpdaterServiceProvider.php`
- Move: `backend/app/Support/Updater/NonceProvenance.php` → `packages/updater/src/V2/NonceProvenance.php` (verify callers first)
- Create: `backend/app/Repositories/EloquentSystemUpdateRepository.php`
- Create: `backend/app/Support/Updater/{UserOperatorResolver.php, AppRequestSigner.php}`
- Modify: `backend/app/Models/SystemUpdate.php` (implements `SystemUpdateRecord`)
- Modify: `backend/app/Providers/AppServiceProvider.php` (bindings)
- Modify: `packages/updater/src` interiors (14 files — port migration)
- Modify: `backend/tests/Unit/Updater/UpdaterLocRatchetTest.php` (baseline entry)

---

### Task 0: Branch + baseline

- [ ] **Step 1: Branch off master**

```bash
cd /Users/macbook/Developer/php/web-cms
git checkout master
git checkout -b feature/updater-seams-2026-09-19
```

- [ ] **Step 2: Baseline the updater suites**

```bash
cd backend
/opt/homebrew/bin/php artisan test --filter=Updater 2>&1 | tail -3
vendor/bin/phpunit -c phpunit.xml tests/Unit/Updater tests/Feature/Updater 2>&1 | tail -3
```

Expected: all green (401 tests incl. 1 skipped in the scoped run). Record the counts.

---

### Task 1: Contracts + app implementations (no call-site changes yet)

**Files:**
- Create the five `packages/updater/src/Contracts/*.php` interfaces
- Create `backend/app/Repositories/EloquentSystemUpdateRepository.php`
- Create `backend/app/Support/Updater/UserOperatorResolver.php` (resolver + identity adapter in one file)
- Create `backend/app/Support/Updater/AppRequestSigner.php`
- Modify `backend/app/Models/SystemUpdate.php` (implement `SystemUpdateRecord`)
- Test: `backend/tests/Feature/Updater/V2/SystemUpdateContractTest.php`

**Interfaces (exact):**

```php
namespace WebCms\Updater\Contracts;

interface SystemUpdateRecord
{
    public function id(): int;
    public function status(): string;
    public function version(): ?string;
    public function fromVersion(): ?string;
    public function checksum(): ?string;
    public function artifactPath(): ?string;
    public function manifest(): array;
    public function persist(array $attributes): void;
    public function appendLog(string $message, array $context = []): void;
}

interface SystemUpdateRepository
{
    public function find(int $id): ?SystemUpdateRecord;
    public function lockForUpdate(int $id): ?SystemUpdateRecord;
    public function existsWithStatusIn(array $statuses): bool;
    /** @return iterable<SystemUpdateRecord> latest completed first */
    public function completedLatest(): iterable;
}

interface OperatorIdentity
{
    public function id(): int;
    public function isActive(): bool;
    public function isAdminIt(): bool;
}

interface OperatorResolver
{
    public function current(): ?OperatorIdentity;
}

interface RequestSigner
{
    public function keyId(): string;
    public function canonicalizeQuery(string $rawQuery): string;
    /** @return array<string, string> */
    public function headers(string $scheme, string $method, string $path, string $rawQuery, string $body, int $timestamp, string $secret): array;
}
```

**SystemUpdate implementation notes:**
- `id(): int` → `(int) $this->getKey()`; `status(): string` → `(string) $this->status`; `version()/fromVersion()/checksum()/artifactPath()` → `$this->version` etc.; `manifest(): array` → `$this->manifest ?? []`; `persist(array $attributes): void` → `$this->forceFill($attributes)->save()`; `appendLog` already matches.
- Property access MUST keep working (`$model->status`) — pinned by the contract test.
- `version()` vs `$model->version` — the interface method returns the attribute; never call `$this->version()` inside (recursion guard is property access).

**Repository implementation:** wrap the four static sites verbatim (`find` → `SystemUpdate::query()->find`, `lockForUpdate` → `whereKey()->lockForUpdate()->first()`, `existsWithStatusIn` → `whereIn('status', $statuses)->exists()`, `completedLatest` → `where('status', COMPLETED)->latest('id')->get()` — returns models, which satisfy the record interface).

**OperatorResolver:** `current(): ?OperatorIdentity` → `auth()->user()` if instanceof `User`, wrapped in an anonymous class or small `UserOperatorIdentity` implementing `id()/isActive()/isAdminIt()`.

**AppRequestSigner:** move the header-building from `BackendProbe:65-100` into this class; `keyId()` returns `ValidateApiSignature::KEY_ID_BUILD_V1`; `canonicalizeQuery()` delegates to `CanonicalQuery::canonicalize` and normalizes `MalformedQueryException` into a package `ControlPlaneException`.

- [ ] **Step 1: Write the contract test (failing)**

`SystemUpdateContractTest` asserts on a real `SystemUpdate::factory()->create([...])`:
- every `SystemUpdateRecord` method returns the attribute value (`status()`, `version()`, `manifest()` array, `persist(['error' => 'x'])` persisting, `appendLog` appending);
- **property access still works after the methods exist** (`$update->status === $update->status()`, `$update->version === $update->version()`);
- repository methods work against seeded rows (`find/lockForUpdate/existsWithStatusIn/completedLatest`);
- `AppRequestSigner` headers verify with the same scheme the old `BackendProbe` produced (assert exact header keys; a value-level round-trip via `CanonicalQuery` is enough).

- [ ] **Step 2: Run RED** — `cd backend && /opt/homebrew/bin/php artisan test --filter=SystemUpdateContractTest` (interfaces missing).

- [ ] **Step 3: Implement contracts + implementations + model methods.** Run `composer reinstall web-cms/updater` (interfaces live in the package) then run the test GREEN.

- [ ] **Step 4: Updater suites still green** (`php artisan test --filter=Updater`). **Step 5: Ratchet baseline entry** (only if package LOC grew): add a dated entry to `UpdaterLocRatchetTest`'s baseline history (`+N for Contracts ports (ADR-001 next-step #1)`) and raise `BASELINE` accordingly.

- [ ] **Step 6: Commit** — `refactor(updater): contract ports + app implementations (no call-site changes)`.

---

### Task 2: Migrate package internals to the ports

**Files:** the 14 package files with `use App\`.

Mechanical patterns (apply per file; keep every behavior identical):
- `use App\Models\SystemUpdate;` → **remove**; the variable carrying it should be typed `SystemUpdateRecord` where a type is needed.
- `SystemUpdate::query()->find($id)` → `app(SystemUpdateRepository::class)->find($id)` (replace the 4 static sites with the repository).
- `$x->status` (record variable) → `$x->status()`; same for `version`/`from_version`→`fromVersion()`/`checksum`/`artifact_path`→`artifactPath()`, `getAttribute('manifest')` → `manifest()`.
- `$x->forceFill([...])->save()` → `$x->persist([...])` (~39 sites).
- `App\Models\User` usages → `OperatorResolver` (`current()`, then `->id()/->isActive()/->isAdminIt()`).
- `NonceAuthority:9` `use App\Support\Updater\NonceProvenance;` — delete in Task 3 when the class moves.
- Type-hints and docblocks referencing `SystemUpdate` → `SystemUpdateRecord` (61 sites; `grep -rn "SystemUpdate" packages/updater/src` to enumerate; leave `SchemaLifecycle`/`LifecycleStatus` docblock mentions for last).

- [ ] **Step 1: Migrate one file end-to-end first** — `V2/Phases/OperationPersistence.php` (has both static sites + writes); `composer reinstall web-cms/updater`; run the updater suites; commit only after green.
- [ ] **Step 2: Migrate the remaining files in small batches** (phases first, then services), running `php artisan test --filter=Updater` after each batch. Reconcile each failure before proceeding — never guess.
- [ ] **Step 3: Prove the severing** — `grep -rn "use App\\\\" packages/updater/src` returns ONLY `NonceProvenance` (handled next task) or empty.
- [ ] **Step 4: Commit** per batch or one commit — `refactor(updater): migrate internals to contract ports`.

---

### Task 3: Move `NonceProvenance` into the package; inject `BackendProbe`

- [ ] **Step 1: Verify callers** — `grep -rn "NonceProvenance" backend/app backend/tests packages/updater/src | grep -v "Support/Updater/NonceProvenance.php"`. KNOWN callers (recorded 2026-09-19 during execution): package `NonceAuthority:531-532` (`validateProvenance`) **and** app `backend/app/Http/Middleware/CutoverNonceProvenance.php:7,35` (`bootKey()` — sign side; middleware import updates to the package namespace as part of this task). `CutoverNonceProvenance` hits elsewhere are the different middleware class — ignore. Any ADDITIONAL live app-side caller: STOP and record before proceeding.
- [ ] **Step 2: `git mv backend/app/Support/Updater/NonceProvenance.php packages/updater/src/V2/NonceProvenance.php`**, update namespace to `WebCms\Updater\V2`, update the import in `NonceAuthority`, update the one-line import in `backend/app/Http/Middleware/CutoverNonceProvenance.php`, `composer reinstall web-cms/updater`, updater suites green. Ratchet will trip (~+86 LOC): add the dated entry and raise `BASELINE`.
- [ ] **Step 3: `BackendProbe` injection** — replace the hardcoded `new BackendProbe` (`ActivatePhase:101`) with `app(BackendProbe::class)` or constructor injection; have `BackendProbe` accept `RequestSigner` (constructor param) and delete its `use App\...` imports; replace header-building with `RequestSigner::headers()`; normalize `MalformedQueryException` via the port.
- [ ] **Step 4: `grep -rn "use App\\\\" packages/updater/src` → expected EMPTY.** Updater suites green. Commit — `refactor(updater): move NonceProvenance in-package, inject probe signer`.

---

### Task 4: Provider wiring + final verification

- [ ] **Step 1: `UpdaterServiceProvider`** (package) — binds `SystemUpdateRepository::class` to a fail-fast default that throws `UpdaterException('bind a SystemUpdateRepository implementation')` unless the app overrides. Register via `packages/updater/composer.json` `extra.laravel.providers`, `composer reinstall web-cms/updater`.
- [ ] **Step 2: App bindings** — `backend/app/Providers/AppServiceProvider.php::register()` binds `SystemUpdateRepository` → `EloquentSystemUpdateRepository`, `OperatorResolver` → `UserOperatorResolver`, `RequestSigner` → `AppRequestSigner`.
- [ ] **Step 3: Full gates** — `cd backend && composer test` (all green, same pass count as baseline) + `/opt/homebrew/bin/php -d memory_limit=1G vendor/bin/phpstan analyse --no-progress`.
- [ ] **Step 4: ADR note** — append a dated line to `docs/adr-001-updater-scope.md` recording that next-step #1 (sever `App\Models` coupling) is complete. Commit — `refactor(updater): service provider wiring; App coupling severed`.

---

### Task 5: Archive + handoff note

- [ ] **Step 1:** Commit the final report — the plan file already lives under
  `docs/archive/2026-09-19/`, and `ops/scripts/archive-plan.sh` only accepts a
  root `plan-*.md`, so running it here would fail. Do not re-archive.
- [ ] **Step 2:** In the final report, list the two follow-ups this plan intentionally does NOT cover: pinning the updater coverage floor (needs one CI run of the visibility step) and the operator signing-variable rollout (owned by the remediation plan).

## Out of scope

- LOC ratchet re-lowering (the added contracts are the justified floor).
- CI coverage floor for the package (separate follow-up once the visibility run reports).
- Any behavior/feature change inside the updater; any file-splitting refactor of the large services (explicitly frozen by ADR-001).

## Self-review

- **Coverage:** every deep-dive artifact is placed: 5 contracts → T1/T4; model interface + property-collision regression → T1; repository/operator/signer adapters → T1; mechanical port migration of 14 files/61 sites/4 statics/39 writes → T2; inverted `NonceProvenance` dependency → T3; hardcoded probe → T3; provider + composer refresh + final gates + ADR note → T4. Ratchet growth handled explicitly. Follow-ups named.
- **Placeholders:** none — interfaces are given in full; every mechanical pattern is specified with the enumeration command; every task has exact verification commands and commit messages. The one conditional (app-side `NonceProvenance` caller discovered) has an explicit STOP-and-record instruction.
- **Type consistency:** interface method names match every call-site replacement in T2 (`fromVersion()`/`artifactPath()`/`persist()`/`manifest()`); `completedLatest()` returns models satisfying `SystemUpdateRecord`; `RequestSigner::headers` matches `BackendProbe`'s current header set; binding keys match the container lookups used in T2/T3.
