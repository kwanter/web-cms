<?php

namespace App\Filament\Resources\CaseStatistics;

use App\Filament\Resources\CaseStatistics\Pages\CreateCaseStatistic;
use App\Filament\Resources\CaseStatistics\Pages\EditCaseStatistic;
use App\Filament\Resources\CaseStatistics\Pages\ListCaseStatistics;
use App\Filament\Resources\CaseStatistics\Schemas\CaseStatisticForm;
use App\Filament\Resources\CaseStatistics\Tables\CaseStatisticsTable;
use App\Models\CaseStatistic;
use BackedEnum;
use Filament\Resources\Resource;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Filament\Tables\Table;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Gate;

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
        return Gate::allows('viewAny', CaseStatistic::class);
    }

    public static function canCreate(): bool
    {
        return Gate::allows('create', CaseStatistic::class);
    }

    public static function canEdit(Model $record): bool
    {
        return Gate::allows('update', $record);
    }

    public static function canDelete(Model $record): bool
    {
        return Gate::allows('delete', $record);
    }

    public static function canDeleteAny(): bool
    {
        return Gate::allows('deleteAny', CaseStatistic::class);
    }
}
