<?php

namespace App\Filament\Resources\Surveys\Schemas;

use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Forms\Components\Textarea;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Schema;

class SurveyForm
{
    public static function configure(Schema $schema): Schema
    {
        return $schema
            ->components([
                Section::make('Survey')
                    ->schema([
                        Select::make('survey_type')
                            ->options([
                                'skm' => 'SKM',
                                'ipk' => 'IPK',
                                'spkp' => 'SPKP',
                            ])
                            ->required(),
                        TextInput::make('period')
                            ->required(),
                        TextInput::make('score')
                            ->numeric(),
                        TextInput::make('link_detail')
                            ->url(),
                        Textarea::make('summary')
                            ->rows(4)
                            ->columnSpanFull(),
                    ])
                    ->columns(2),
            ]);
    }
}
