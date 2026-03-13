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
                Section::make('Statistic')
                    ->schema([
                        TextInput::make('period')
                            ->required()
                            ->helperText('Example: 2026-03 or Semester I 2026'),
                        Select::make('case_type')
                            ->options([
                                'pidana' => 'Pidana',
                                'perdata' => 'Perdata',
                            ])
                            ->required(),
                        TextInput::make('classification')
                            ->required(),
                        TextInput::make('count')
                            ->numeric()
                            ->required()
                            ->default(0),
                    ])
                    ->columns(2),
            ]);
    }
}
