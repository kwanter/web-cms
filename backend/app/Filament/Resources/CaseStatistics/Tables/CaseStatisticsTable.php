<?php

namespace App\Filament\Resources\CaseStatistics\Tables;

use App\Models\CaseStatistic;
use Filament\Actions\BulkActionGroup;
use Filament\Actions\DeleteBulkAction;
use Filament\Actions\EditAction;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Table;

class CaseStatisticsTable
{
    public static function configure(Table $table): Table
    {
        return $table
            ->columns([
                TextColumn::make('period')
                    ->sortable()
                    ->searchable(),
                TextColumn::make('case_type')
                    ->badge()
                    ->sortable(),
                TextColumn::make('classification')
                    ->searchable(),
                TextColumn::make('sisa_bulan_lalu')
                    ->label('Sisa')
                    ->sortable(),
                TextColumn::make('perkara_masuk')
                    ->label('Masuk')
                    ->sortable(),
                TextColumn::make('putus')
                    ->label('Putus')
                    ->sortable(),
                TextColumn::make('minutasi')
                    ->label('Minutasi')
                    ->sortable(),
                TextColumn::make('belum_minutasi')
                    ->label('Belum Min.')
                    ->sortable(),
                TextColumn::make('sisa')
                    ->label('Sisa Akhir')
                    ->sortable(),
            ])
            ->filters([
                SelectFilter::make('case_type')
                    ->options([
                        'pidana' => 'Pidana',
                        'perdata' => 'Perdata',
                    ]),
                SelectFilter::make('period')
                    ->options(fn () => CaseStatistic::query()
                        ->select('period')
                        ->distinct()
                        ->orderByDesc('period')
                        ->pluck('period', 'period')
                        ->toArray()),
            ])
            ->recordActions([
                EditAction::make(),
            ])
            ->toolbarActions([
                BulkActionGroup::make([
                    DeleteBulkAction::make(),
                ]),
            ]);
    }
}
