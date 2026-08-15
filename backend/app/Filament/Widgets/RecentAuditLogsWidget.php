<?php

namespace App\Filament\Widgets;

use App\Models\AuditLog;
use App\Support\AdminRole;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;
use Filament\Widgets\TableWidget;

class RecentAuditLogsWidget extends TableWidget
{
    protected static ?string $heading = 'Audit Log Terbaru';

    public static function canView(): bool
    {
        return AdminRole::isAdminIt(auth()->user());
    }

    public function table(Table $table): Table
    {
        return $table
            ->query(AuditLog::query()->latest()->limit(5))
            ->columns([
                TextColumn::make('module')->badge(),
                TextColumn::make('action_type'),
                TextColumn::make('user.name')->label('User')->default('-'),
                TextColumn::make('created_at')->since(),
            ]);
    }
}
