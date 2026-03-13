<?php

namespace App\Filament\Resources\Surveys\Tables;

use Filament\Actions\BulkActionGroup;
use Filament\Actions\DeleteBulkAction;
use Filament\Actions\EditAction;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Table;

class SurveysTable
{
    public static function configure(Table $table): Table
    {
        return $table
            ->columns([
                TextColumn::make('survey_type')
                    ->badge(),
                TextColumn::make('period')
                    ->sortable()
                    ->searchable(),
                TextColumn::make('score')
                    ->sortable(),
                TextColumn::make('link_detail')
                    ->limit(40),
            ])
            ->filters([
                SelectFilter::make('survey_type')
                    ->options([
                        'skm' => 'SKM',
                        'ipk' => 'IPK',
                        'spkp' => 'SPKP',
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
