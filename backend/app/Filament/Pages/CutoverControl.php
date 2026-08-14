<?php

declare(strict_types=1);

namespace App\Filament\Pages;

use App\Models\SystemUpdate;
use App\Services\Updater\V2\LifecycleStatus;
use App\Services\Updater\V2\NonceAuthority;
use Filament\Forms\Components\TextInput;
use Filament\Forms\Components\ToggleButtons;
use Filament\Pages\Page;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Illuminate\Support\Facades\Gate;

/**
 * Filament-only cutover nonce authority page — PURE UI SHELL.
 *
 * This page renders the form controls. All real issue/submit actions POST to
 * the dedicated named routes via fetch() from the Blade template. No Livewire
 * mutation methods exist here — the nonce plaintext never touches component
 * state, server session, snapshots, or browser storage.
 *
 * The Blade view (cutover-control.blade.php) handles:
 * - Issue: POST /admin/cutover/issue → renders one-time plaintext from response
 * - Submit: POST /admin/cutover/activate or /admin/cutover/rollback
 * - All with real CSRF token from the page meta tag
 */
final class CutoverControl extends Page
{
    protected string $view = 'filament.pages.cutover-control';

    protected static ?string $title = 'Cutover Control';

    protected static ?string $navigationLabel = 'Cutover Control';

    protected static string|\UnitEnum|null $navigationGroup = 'System';

    protected static string|\BackedEnum|null $navigationIcon = Heroicon::OutlinedArrowPath;

    /** @var array<string, mixed>|null */
    public ?array $data = [];

    public ?string $lastResult = null;

    public ?SystemUpdate $latestUpdate = null;

    public static function canAccess(): bool
    {
        return Gate::allows('manage-system');
    }

    public function mount(): void
    {
        $this->data = [
            'update_id' => null,
            'action' => NonceAuthority::ACTION_ACTIVATE,
        ];
        $this->latestUpdate = $this->resolveLatestUpdate();
    }

    protected function form(Schema $schema): Schema
    {
        // NOTE: The confirmation phrase is intentionally NOT a Livewire-bound
        // field. It lives only in a plain DOM <textarea> (see the Blade view)
        // so the secret never enters component public state or the snapshot.
        return $schema->components([
            Section::make('Cutover Nonce Authority')
                ->schema([
                    TextInput::make('update_id')
                        ->label('Update ID')
                        ->helperText('SystemUpdate ID awaiting cutover.'),
                    ToggleButtons::make('action')
                        ->label('Action')
                        ->options([
                            NonceAuthority::ACTION_ACTIVATE => 'Activate',
                            NonceAuthority::ACTION_CUTOVER => 'Combined Cutover',
                            NonceAuthority::ACTION_ROLLBACK => 'Rollback',
                        ])
                        ->default(NonceAuthority::ACTION_ACTIVATE)
                        ->inline(),
                ]),
        ]);
    }

    /**
     * Stable JSON contract for the Alpine layer: explicit endpoints, action
     * set, and lifecycle wait states. Lets the page advertise a typed contract
     * instead of brittle inline JS templating and keeps secrets out of Livewire.
     *
     * @return array<string, mixed>
     */
    public function getEndpoints(): array
    {
        return [
            'endpoints' => [
                'issue' => route('admin.cutover.issue'),
                'activate' => route('admin.cutover.activate'),
                'cutover' => route('admin.cutover.cutover'),
                'rollback' => route('admin.cutover.rollback'),
                'resume' => route('admin.cutover.resume'),
            ],
            'actions' => [
                NonceAuthority::ACTION_ACTIVATE,
                NonceAuthority::ACTION_CUTOVER,
                NonceAuthority::ACTION_ROLLBACK,
            ],
            'wait_states' => [
                LifecycleStatus::AWAITING_FRONTEND_STOP,
                LifecycleStatus::AWAITING_NODE_RESTART,
            ],
            'phrase_grammar' => 'NODE UP CUTOVER <version> <frontend_build> <backend_checksum_short> <nonce>',
            'node_state_label' => [
                LifecycleStatus::AWAITING_FRONTEND_STOP => 'Node UP',
                LifecycleStatus::AWAITING_NODE_RESTART => 'Node UP',
            ],
        ];
    }

    private function resolveLatestUpdate(): ?SystemUpdate
    {
        $statuses = [
            LifecycleStatus::AWAITING_CUTOVER_NONCE,
            LifecycleStatus::AWAITING_FRONTEND_STOP,
            LifecycleStatus::AWAITING_NODE_RESTART,
        ];

        return SystemUpdate::query()
            ->whereIn('status', $statuses)
            ->orderByDesc('id')
            ->first();
    }
}
