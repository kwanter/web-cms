<?php

namespace App\Filament\Resources\CaseStatistics;

use App\Filament\Resources\CaseStatistics\Pages\CreateCaseStatistic;
use App\Filament\Resources\CaseStatistics\Pages\EditCaseStatistic;
use App\Filament\Resources\CaseStatistics\Pages\ListCaseStatistics;
use App\Filament\Resources\CaseStatistics\Schemas\CaseStatisticForm;
use App\Filament\Resources\CaseStatistics\Tables\CaseStatisticsTable;
use App\Models\CaseStatistic;
use App\Support\AdminAccess;
use BackedEnum;
use Filament\Resources\Resource;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Table;

class CaseStatisticResource extends Resource
{
    protected static ?string $model = CaseStatistic::class;

    protected static string|BackedEnum|null $navigationIcon = Heroicon::OutlinedChartBar;

    protected static string|\UnitEnum|null $navigationGroup = 'Reports';

    public static function form(Schema $schema): Schema
    {
        return CaseStatisticForm::configure($schema);
    }

    public static function table(Table $table): Table
    {
        return CaseStatisticsTable::configure($table);
    }

    public static function getRelations(): array
    {
        return [];
    }

    public static function getPages(): array
    {
        return [
            'index' => ListCaseStatistics::route('/'),
            'create' => CreateCaseStatistic::route('/create'),
            'edit' => EditCaseStatistic::route('/{record}/edit'),
        ];
    }

    public static function canViewAny(): bool
    {
        return AdminAccess::canManageContent();
    }

    public static function canCreate(): bool
    {
        return AdminAccess::canManageContent();
    }

    public static function canEdit(\Illuminate\Database\Eloquent\Model $record): bool
    {
        return AdminAccess::canManageContent();
    }

    public static function canDelete(\Illuminate\Database\Eloquent\Model $record): bool
    {
        return AdminAccess::canManageContent();
    }

    public static function canDeleteAny(): bool
    {
        return AdminAccess::canManageContent();
    }
}
