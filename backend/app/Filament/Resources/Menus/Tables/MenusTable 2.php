<?php

namespace App\Filament\Resources\Menus\Tables;

use Filament\Actions\BulkActionGroup;
use Filament\Actions\DeleteBulkAction;
use Filament\Actions\EditAction;
use Filament\Tables\Columns\IconColumn;
use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Filters\SelectFilter;
use Filament\Tables\Table;

class MenusTable
{
    public static function configure(Table $table): Table
    {
        return $table
            ->defaultSort('sort_order')
            ->reorderable('sort_order')
            ->columns([
                TextColumn::make('label')
                    ->searchable()
                    ->sortable(),
                TextColumn::make('parent.label')
                    ->label('Parent')
                    ->default('-'),
                TextColumn::make('menu_location')
                    ->badge(),
                TextColumn::make('link_type')
                    ->badge(),
                TextColumn::make('url')
                    ->wrap(),
                TextColumn::make('sort_order')
                    ->sortable(),
                IconColumn::make('is_active')
                    ->boolean(),
            ])
            ->filters([
                SelectFilter::make('menu_location')
                    ->options([
                        'header' => 'Header',
                        'footer' => 'Footer',
                    ]),
                SelectFilter::make('link_type')
                    ->options([
                        'route' => 'Internal route',
                        'page' => 'Page',
                        'post' => 'Post',
                        'external' => 'External URL',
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
