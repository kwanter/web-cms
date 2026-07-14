<?php

declare(strict_types=1);

namespace Tests\Feature\Filament;

use App\Filament\Pages\CutoverControl;
use App\Models\SystemUpdate;
use App\Models\User;
use App\Services\Updater\V2\LifecycleStatus;
use App\Services\Updater\V2\NonceAuthority;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Livewire\Livewire;
use Tests\Feature\Updater\V2\Concerns\HasV2FrontendSandbox;
use Tests\Feature\Updater\V2\Concerns\InteractsWithBrowserSession;
use Tests\TestCase;

/**
 * Filament CutoverControl page integration test: proves the page is accessible
 * with proper role gating and that it renders the form shell. All mutation
 * actions are tested via CutoverHttpTest (dedicated POST routes).
 */
class CutoverControlTest extends TestCase
{
    use HasV2FrontendSandbox, InteractsWithBrowserSession, RefreshDatabase;

    private User $operator;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpSandbox('fc');
        $this->operator = User::factory()->create(['role' => 'admin_it', 'is_active' => true]);
        config(['updater.v2.nonce.session_hmac_key' => bin2hex(random_bytes(32))]);
        config(['updater.v2.nonce.cache_store' => 'array']);
        config(['updater.v2.nonce.require_in_testing' => false]);
        $this->bootBrowserSession();
    }

    protected function tearDown(): void
    {
        $this->tearDownSandbox();
        parent::tearDown();
    }

    public function test_non_admin_it_cannot_access_cutover_page(): void
    {
        $staff = User::factory()->create(['role' => 'staff_humas', 'is_active' => true]);
        $this->actingAs($staff);

        $this->get('/admin/cutover-control')->assertForbidden();
    }

    public function test_admin_it_can_access_cutover_page(): void
    {
        $this->actingAs($this->operator);
        $this->get('/admin/cutover-control')->assertSuccessful();
    }

    public function test_unauthenticated_user_redirected(): void
    {
        $this->get('/admin/cutover-control')->assertRedirect('/admin/login');
    }

    public function test_page_renders_form_with_required_fields(): void
    {
        Livewire::actingAs($this->operator)
            ->test(CutoverControl::class)
            ->assertSee('Cutover Nonce Authority')
            ->assertSee('Update ID')
            ->assertSee('Action')
            ->assertSee('Confirmation Phrase');
    }

    public function test_page_advertises_distinct_cutover_contract_and_existing_actions(): void
    {
        $this->actingAs($this->operator);
        $response = $this->get('/admin/cutover-control');
        $response->assertSuccessful();

        $content = $response->content();
        $this->assertSame(route('admin.cutover.issue'), $this->uiRoute($content, 'issue'));
        $this->assertSame(route('admin.cutover.activate'), $this->uiRoute($content, 'activate'));
        $this->assertSame(route('admin.cutover.cutover'), $this->uiRoute($content, 'cutover'));
        $this->assertSame(route('admin.cutover.rollback'), $this->uiRoute($content, 'rollback'));
        $this->assertSame(route('admin.cutover.resume'), $this->uiRoute($content, 'resume'));
        $this->assertStringContainsString('data-cutover-action-activate="', $content);
        $this->assertStringContainsString('data-cutover-action-cutover="', $content);
        $this->assertStringContainsString('data-cutover-action-rollback="', $content);
        $this->assertStringContainsString('NODE UP CUTOVER &lt;version&gt; &lt;frontend_build&gt; &lt;backend_checksum_short&gt; &lt;nonce&gt;', $content);
        $this->assertStringContainsString('data-cutover-wait-state-frontend_stop="', $content);
        $this->assertStringContainsString('data-cutover-wait-state-node_restart="', $content);
    }

    public function test_combined_cutover_completes_through_page_advertised_routes_with_same_claim(): void
    {
        $update = $this->makeUpdate([
            'frontend' => array_merge([
                'commit' => str_repeat('a', 40),
                'checksum' => str_repeat('b', 64),
                'build_id' => 'filament-cutover',
                'inventory' => ['package.json'],
            ]),
        ]);
        $this->actingAs($this->operator);
        $this->makeOps()->stage($update->id, $this->buildArtifact('filament-cutover'));
        $update->refresh();
        $this->assertSame(LifecycleStatus::AWAITING_CUTOVER_NONCE, $update->status);

        $this->loginAsBrowser($this->operator);
        $page = $this->browserGet('/admin/cutover-control');
        $page->assertSuccessful();
        $content = $page->content();
        $issueRoute = $this->uiRoute($content, 'issue');
        $cutoverRoute = $this->uiRoute($content, 'cutover');
        $resumeRoute = $this->uiRoute($content, 'resume');

        $issue = $this->browserPost($issueRoute, [
            'update_id' => $update->id,
            'action' => NonceAuthority::ACTION_CUTOVER,
        ]);
        $issue->assertOk();
        $phrase = $issue->json('phrase_prefix').' '.$issue->json('plaintext');
        $this->assertMatchesRegularExpression(
            '/^NODE UP CUTOVER 6\.0\.0 filament-cutover [a-f0-9]{12} [A-Z2-7]{26}$/',
            $phrase,
        );

        $cutover = $this->browserPost($cutoverRoute, [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);
        $cutover->assertOk();
        $this->assertSame(LifecycleStatus::AWAITING_FRONTEND_STOP, $cutover->json('status'));
        $claim = $this->cutoverClaim($update);
        $this->assertSame($issue->json('operation_id'), $claim['operation_id']);
        $this->assertSame($issue->json('attestation_id'), $claim['attestation_id']);
        $this->assertSame($issue->json('generation'), $claim['generation']);
        $this->assertSame(NonceAuthority::ACTION_CUTOVER, $claim['action']);
        $this->assertSame(hash('sha256', (string) $issue->json('plaintext')), $claim['nonce_digest']);

        $afterNodeStop = $this->browserPost($resumeRoute, [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);
        $afterNodeStop->assertOk();
        $this->assertSame(LifecycleStatus::AWAITING_NODE_RESTART, $afterNodeStop->json('status'));
        $this->assertSame($claim, $this->cutoverClaim($update));

        $afterNodeStart = $this->browserPost($resumeRoute, [
            'update_id' => $update->id,
            'phrase' => $phrase,
        ]);
        $afterNodeStart->assertOk();
        $this->assertSame(LifecycleStatus::COMPLETED, $afterNodeStart->json('status'));
        $this->assertSame($claim, $this->cutoverClaim($update));
    }

    public function test_non_admin_it_cannot_issue_cutover_action(): void
    {
        $staff = User::factory()->create(['role' => 'staff_humas', 'is_active' => true]);
        $this->loginAsBrowser($staff);

        $response = $this->browserPost($this->uiRoute($this->pageContent(), 'issue'), [
            'update_id' => 1,
            'action' => NonceAuthority::ACTION_CUTOVER,
        ]);

        $this->assertContains($response->status(), [403, 422]);
    }

    public function test_page_does_not_have_livewire_mutation_methods(): void
    {
        // Ensure the page is a pure UI shell — no issue() or submit() Livewire methods.
        $methods = get_class_methods(CutoverControl::class);
        $this->assertNotContains('issue', $methods);
        $this->assertNotContains('submit', $methods);
    }

    public function test_issue_route_returns_no_store_headers(): void
    {
        $update = $this->stageAndAwait();
        $this->actingAs($this->operator);

        $response = $this->postJson('/admin/cutover/issue', [
            'update_id' => $update->id,
            'action' => NonceAuthority::ACTION_ACTIVATE,
        ]);

        $response->assertOk();
        $cacheControl = $response->headers->get('Cache-Control');
        $this->assertStringContainsString('no-store', $cacheControl);
        $this->assertStringContainsString('private', $cacheControl);
        $this->assertStringContainsString('max-age=0', $cacheControl);
        $this->assertStringContainsString('must-revalidate', $cacheControl);
        $response->assertHeader('CDN-Cache-Control', 'no-store');
        $response->assertHeader('Surrogate-Control', 'no-store');
    }

    public function test_issue_response_plaintext_not_in_session_or_manifest(): void
    {
        $update = $this->stageAndAwait();
        $this->actingAs($this->operator);

        $response = $this->postJson('/admin/cutover/issue', [
            'update_id' => $update->id,
            'action' => NonceAuthority::ACTION_ACTIVATE,
        ]);

        $response->assertOk();
        $plaintext = $response->json('plaintext');
        $this->assertNotEmpty($plaintext);

        // Not in session.
        $this->assertStringNotContainsString($plaintext, json_encode(session()->all()));

        // Not in manifest.
        $update->refresh();
        $this->assertStringNotContainsString($plaintext, json_encode($update->getAttribute('manifest')));
    }

    private function stageAndAwait(): SystemUpdate
    {
        config(['updater.v2.nonce.require_in_testing' => false]);
        config(['updater.v2.nonce.session_hmac_key' => bin2hex(random_bytes(32))]);
        config(['updater.v2.nonce.cache_store' => 'array']);
        $this->actingAs($this->operator);
        $update = $this->makeUpdate();
        $artifact = $this->buildArtifact('fc-stage');
        $this->makeOps()->stage($update->id, $artifact);
        $update->refresh();
        $update->forceFill(['status' => LifecycleStatus::AWAITING_FRONTEND_STOP])->save();
        $this->assertSame(LifecycleStatus::AWAITING_FRONTEND_STOP, $update->status);

        return $update;
    }

    /**
     * Extract a stable, machine-readable endpoint attribute from the page so
     * tests assert the same value the Alpine code reads — not a brittle raw
     * substring of the inline JS template.
     */
    private function uiRoute(string $content, string $action): string
    {
        $pattern = '/data-cutover-endpoint-'.preg_quote($action, '/').'="([^"]+)"/';
        $this->assertSame(1, preg_match($pattern, $content, $m), "missing data-cutover-endpoint-{$action} attribute");
        $value = html_entity_decode($m[1], ENT_QUOTES | ENT_HTML5, 'UTF-8');

        return $value;
    }

    private function pageContent(): string
    {
        $this->actingAs($this->operator);
        $response = $this->get('/admin/cutover-control');

        return $response->content();
    }

    /**
     * @return array<string, mixed>
     */
    private function cutoverClaim(SystemUpdate $update): array
    {
        $update->refresh();
        $manifest = (array) $update->getAttribute('manifest');
        $this->assertIsArray($manifest['nonce_claim'] ?? null);

        return $manifest['nonce_claim'];
    }
}
