<?php

namespace App\Filament\Resources\CaseStatistics\Schemas;

use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Schema;

class CaseStatisticForm
{
    public static function configure(Schema $schema): Schema
    {
        return $schema
            ->components([
                Section::make('Identitas')
                    ->schema([
                        TextInput::make('period')
                            ->required()
                            ->helperText('Contoh: 2026-04'),
                        Select::make('case_type')
                            ->options([
                                'pidana' => 'Pidana',
                                'perdata' => 'Perdata',
                            ])
                            ->required(),
                        TextInput::make('classification')
                            ->required(),
                    ])
                    ->columns(3),
                Section::make('Data Statistik (dari SIPP)')
                    ->schema([
                        TextInput::make('sisa_bulan_lalu')
                            ->numeric()
                            ->default(0)
                            ->label('Sisa Bulan Lalu'),
                        TextInput::make('perkara_masuk')
                            ->numeric()
                            ->default(0)
                            ->label('Perkara Masuk'),
                        TextInput::make('putus')
                            ->numeric()
                            ->default(0)
                            ->label('Putus'),
                        TextInput::make('minutasi')
                            ->numeric()
                            ->default(0)
                            ->label('Minutasi'),
                        TextInput::make('belum_minutasi')
                            ->numeric()
                            ->default(0)
                            ->label('Belum Minutasi'),
                        TextInput::make('sisa')
                            ->numeric()
                            ->default(0)
                            ->label('Sisa'),
                    ])
                    ->columns(3),
            ]);
    }
}
