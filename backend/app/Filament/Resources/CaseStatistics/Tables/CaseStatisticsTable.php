<?php

namespace App\Filament\Resources\CaseStatistics\Tables;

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
                    ->badge(),
                TextColumn::make('classification')
                    ->searchable(),
                TextColumn::make('count')
                    ->sortable(),
            ])
            ->filters([
                SelectFilter::make('case_type')
                    ->options([
                        'pidana' => 'Pidana',
                        'perdata' => 'Perdata',
                    ]),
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
