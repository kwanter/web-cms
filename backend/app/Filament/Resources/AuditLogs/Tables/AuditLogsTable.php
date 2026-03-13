<?php

namespace App\Filament\Resources\AuditLogs\Tables;

use Filament\Tables\Columns\TextColumn;
use Filament\Tables\Table;

class AuditLogsTable
{
    public static function configure(Table $table): Table
    {
        return $table
            ->columns([
                TextColumn::make('created_at')
                    ->dateTime('d M Y H:i:s')
                    ->sortable(),
                TextColumn::make('user.name')
                    ->label('User')
                    ->placeholder('System'),
                TextColumn::make('action_type')
                    ->badge(),
                TextColumn::make('module')
                    ->badge(),
                TextColumn::make('record_type')
                    ->limit(40),
                TextColumn::make('record_id'),
                TextColumn::make('ip_address')
                    ->toggleable(),
            ])
            ->filters([
                
            ])
            ->recordActions([])
            ->toolbarActions([]);
    }
}
