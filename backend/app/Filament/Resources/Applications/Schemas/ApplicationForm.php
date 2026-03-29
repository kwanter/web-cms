<?php

namespace App\Filament\Resources\Applications\Schemas;

use Filament\Forms\Components\FileUpload;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\Textarea;
use Filament\Forms\Components\TextInput;
use Filament\Forms\Components\Toggle;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Components\Utilities\Get;
use Filament\Schemas\Schema;

class ApplicationForm
{
    public static function configure(Schema $schema): Schema
    {
        return $schema
            ->components([
                Section::make('Application')
                    ->schema([
                        TextInput::make('name')
                            ->required()
                            ->maxLength(255),
                        TextInput::make('slug')
                            ->required()
                            ->maxLength(255),
                        TextInput::make('url_link')
                            ->label('Public URL')
                            ->required()
                            ->url(),
                        Select::make('category')
                            ->options([
                                'mahkamah_agung' => 'Mahkamah Agung',
                                'pn' => 'Pengadilan Negeri',
                                'layanan' => 'Layanan',
                                'inovasi_internal' => 'Inovasi Internal',
                            ])
                            ->required(),
                        Select::make('location')
                            ->options([
                                'homepage' => 'Homepage',
                                'sidebar' => 'Sidebar',
                            ])
                            ->required(),
                        TextInput::make('sort_order')
                            ->numeric()
                            ->required()
                            ->default(0),
                        Toggle::make('is_active')
                            ->default(true),
                        Textarea::make('description')
                            ->rows(4)
                            ->columnSpanFull(),
                        FileUpload::make('icon_path')
                            ->disk('public')
                            ->directory('applications/icons')
                            ->visibility('public')
                            ->image(),
                        FileUpload::make('banner_path')
                            ->disk('public')
                            ->directory('applications/banners')
                            ->visibility('public')
                            ->image()
                            ->required(fn (Get $get): bool => $get('location') === 'sidebar' || $get('category') === 'inovasi_internal')
                            ->helperText('Sidebar and internal innovation entries require a banner asset so the homepage slider has a dedicated visual.'),
                    ])
                    ->columns(2),
            ]);
    }
}
