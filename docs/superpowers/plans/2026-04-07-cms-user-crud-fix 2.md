# CMS User CRUD Fix — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use `superpowers:subagent-driven-development` (recommended) or `superpowers:executing-plans` to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix CMS user CRUD — add missing `destroy()` method, add `is_active` column + validation, include field in UserResource.

**Architecture:** Migration adds `is_active` to users table. Backend updated to accept, store, and return `is_active`. Feature tests cover full CRUD.

**Tech Stack:** Laravel 12, PHP 8.2, PHPUnit (SQLite in-memory)

---

## Files Touched

| File | Change |
|------|--------|
| `backend/database/migrations/` | New migration: add `is_active` to users |
| `backend/app/Models/User.php` | Add `is_active` to `$fillable`, cast as `bool`, default `true` |
| `backend/app/Http/Controllers/Api/V1/Admin/UserController.php` | Add `destroy()`, add `is_active` to validation, add cast to bool |
| `backend/app/Http/Resources/Api/V1/Admin/UserResource.php` | Include `is_active` in response |
| `backend/tests/Feature/UserApiTest.php` | Test: list, create (with is_active), update (with is_active), delete |
| `frontend/src/lib/cms-admin-types.ts` | `AdminUser.is_active`, `AdminUserFormData.is_active` — already correct, no change needed |

---

## Task 1: Add `is_active` Migration

**Files:**
- Create: `backend/database/migrations/2026_04_07_000000_add_is_active_to_users_table.php`

- [ ] **Step 1: Create migration**

Filename: `2026_04_07_000000_add_is_active_to_users_table.php`

```php
<?php

declare(strict_types=1);

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->boolean('is_active')->default(true)->after('role');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table): void {
            $table->dropColumn('is_active');
        });
    }
};
```

- [ ] **Step 2: Run migration**

```bash
cd /Users/macbook/Documents/Developer/php/web-cms/backend
php artisan migrate --force
```

Expected: `Migrated: 2026_04_07_000000_add_is_active_to_users_table.php`

- [ ] **Step 3: Commit**

```bash
git add backend/database/migrations/2026_04_07_000000_add_is_active_to_users_table.php
git commit -m "feat(cms): add is_active column to users table"
```

---

## Task 2: Update User Model

**Files:**
- Modify: `backend/app/Models/User.php:22-30` (fillable + casts)

- [ ] **Step 1: Add `is_active` to `$fillable`**

In `$fillable`, add `'is_active'` after `'role'`.

```php
protected $fillable = [
    'nip',
    'name',
    'role',
    'is_active',   // ← add this
    'password',
    'last_login_at',
];
```

- [ ] **Step 2: Add `is_active` to `$casts`**

```php
protected function casts(): array
{
    return [
        'last_login_at' => 'datetime',
        'password' => 'hashed',
        'is_active' => 'boolean',   // ← add this
    ];
}
```

- [ ] **Step 3: Commit**

```bash
git add backend/app/Models/User.php
git commit -m "feat(cms): add is_active to User model fillable and casts"
```

---

## Task 3: Add `destroy()` + `is_active` Validation to UserController

**Files:**
- Modify: `backend/app/Http/Controllers/Api/V1/Admin/UserController.php`

- [ ] **Step 1: Add `destroy()` method**

After `update()`, add:

```php
public function destroy(User $user): JsonResponse
{
    $user->delete();

    return response()->json(null, 204);
}
```

- [ ] **Step 2: Add `is_active` to `store()` validation**

In `store()`, change the validation array from:
```php
'role' => ['required', 'string', 'in:admin_it,staff_humas'],
'password' => ['required', 'string', 'min:8'],
```
to:
```php
'role' => ['required', 'string', 'in:admin_it,staff_humas'],
'is_active' => ['sometimes', 'boolean'],
'password' => ['required', 'string', 'min:8'],
```

Also cast `$validated['is_active']` to bool after hashing password:
```php
$validated['is_active'] = (bool) ($validated['is_active'] ?? true);
```

- [ ] **Step 3: Add `is_active` to `update()` validation**

In `update()`, add to the validation array:
```php
'is_active' => ['sometimes', 'boolean'],
```

Also before `$user->update($validated)`, normalize:
```php
if (isset($validated['is_active'])) {
    $validated['is_active'] = (bool) $validated['is_active'];
}
```

- [ ] **Step 4: Commit**

```bash
git add backend/app/Http/Controllers/Api/V1/Admin/UserController.php
git commit -m "feat(cms): add destroy method and is_active validation to UserController"
```

---

## Task 4: Add `is_active` to UserResource

**Files:**
- Modify: `backend/app/Http/Resources/Api/V1/Admin/UserResource.php:18-25`

- [ ] **Step 1: Add `is_active` to resource array**

```php
public function toArray(Request $request): array
{
    return [
        'id' => $this->id,
        'nip' => $this->nip,
        'name' => $this->name,
        'role' => $this->role,
        'is_active' => (bool) $this->is_active,
        'last_login_at' => $this->last_login_at,
        'created_at' => $this->created_at,
        'updated_at' => $this->updated_at,
    ];
}
```

- [ ] **Step 2: Commit**

```bash
git add backend/app/Http/Resources/Api/V1/Admin/UserResource.php
git commit -m "feat(cms): include is_active in UserResource response"
```

---

## Task 5: Write Feature Tests

**Files:**
- Create: `backend/tests/Feature/UserApiTest.php`

- [ ] **Step 1: Write test class**

```php
<?php

declare(strict_types=1);

namespace Tests\Feature\Api\V1\Admin;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class UserApiTest extends TestCase
{
    use RefreshDatabase;

    private User $adminUser;

    protected function setUp(): void
    {
        parent::setUp();
        $this->adminUser = User::factory()->create(['role' => 'admin_it']);
    }

    public function test_index_returns_paginated_users(): void
    {
        User::factory()->count(3)->create();

        $response = $this->actingAs($this->adminUser, 'sanctum')
            ->getJson('/api/v1/admin/users');

        $response->assertOk()
            ->assertJsonStructure(['data', 'meta']);
        $this->assertCount(4, $response->json('data'));
    }

    public function test_store_creates_user_with_is_active(): void
    {
        $payload = [
            'nip' => '19990101001',
            'name' => 'Budi Santoso',
            'role' => 'staff_humas',
            'password' => 'secretpassword',
            'is_active' => true,
        ];

        $response = $this->actingAs($this->adminUser, 'sanctum')
            ->postJson('/api/v1/admin/users', $payload);

        $response->assertCreated();
        $this->assertTrue((bool) $response->json('data.is_active'));
        $this->assertDatabaseHas('users', ['nip' => '19990101001']);
    }

    public function test_store_defaults_is_active_to_true(): void
    {
        $payload = [
            'nip' => '19990101002',
            'name' => 'Dewi Lestari',
            'role' => 'staff_humas',
            'password' => 'secretpassword',
        ];

        $response = $this->actingAs($this->adminUser, 'sanctum')
            ->postJson('/api/v1/admin/users', $payload);

        $response->assertCreated();
        $this->assertTrue((bool) $response->json('data.is_active'));
    }

    public function test_show_returns_user_with_is_active(): void
    {
        $user = User::factory()->create(['is_active' => false]);

        $response = $this->actingAs($this->adminUser, 'sanctum')
            ->getJson("/api/v1/admin/users/{$user->id}");

        $response->assertOk();
        $this->assertFalse((bool) $response->json('data.is_active'));
    }

    public function test_update_toggles_is_active(): void
    {
        $user = User::factory()->create(['is_active' => true]);

        $response = $this->actingAs($this->adminUser, 'sanctum')
            ->putJson("/api/v1/admin/users/{$user->id}", ['is_active' => false]);

        $response->assertOk();
        $this->assertFalse((bool) $response->json('data.is_active'));
        $this->assertDatabaseHas('users', ['id' => $user->id, 'is_active' => false]);
    }

    public function test_destroy_deletes_user(): void
    {
        $user = User::factory()->create();

        $response = $this->actingAs($this->adminUser, 'sanctum')
            ->deleteJson("/api/v1/admin/users/{$user->id}");

        $response->assertNoContent();
        $this->assertDatabaseMissing('users', ['id' => $user->id]);
    }

    public function test_store_rejects_unknown_is_active_value(): void
    {
        $payload = [
            'nip' => '19990101003',
            'name' => 'Reject Test',
            'role' => 'staff_humas',
            'password' => 'secretpassword',
            'is_active' => 'not-a-boolean',
        ];

        $response = $this->actingAs($this->adminUser, 'sanctum')
            ->postJson('/api/v1/admin/users', $payload);

        $response->assertStatus(422);
    }
}
```

- [ ] **Step 2: Run tests**

```bash
cd /Users/macbook/Documents/Developer/php/web-cms/backend
php artisan test --filter=UserApiTest
```

Expected: 7 tests pass

- [ ] **Step 3: Commit**

```bash
git add backend/tests/Feature/UserApiTest.php
git commit -m "test(cms): add UserApiTest covering full CRUD with is_active"
```

---

## Progress

- [x] Task 1: Migration created + run — `efd5d83`
- [x] Task 2: User model updated — `db7473e`
- [x] Task 3: UserController updated (destroy + is_active validation) — `069dab5`
- [x] Task 4: UserResource updated — `5ddc040`
- [x] Task 5: Feature tests written + passing — `c0a2ac6`
- [x] Bonus fix: `UserController::index()` response structure fixed to match other admin controllers

**73 tests passing (was 66, +7 new UserApiTest)**