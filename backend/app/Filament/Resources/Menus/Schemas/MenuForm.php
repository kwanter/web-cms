<?php

namespace App\Filament\Resources\Menus\Schemas;

use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Forms\Components\Toggle;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Components\Utilities\Get;
use Filament\Schemas\Schema;

class MenuForm
{
    public static function configure(Schema $schema): Schema
    {
        return $schema
            ->components([
                Section::make('Menu item')
                    ->schema([
                        Select::make('parent_id')
                            ->relationship('parent', 'label')
                            ->searchable()
                            ->preload(),
                        TextInput::make('label')
                            ->required()
                            ->maxLength(255),
                        Select::make('menu_location')
                            ->options([
                                'header' => 'Header',
                                'footer' => 'Footer',
                            ])
                            ->required(),
                        Select::make('link_type')
                            ->options([
                                'route' => 'Internal route',
                                'page' => 'Page',
                                'post' => 'Post',
                                'external' => 'External URL',
                            ])
                            ->default('route')
                            ->required()
                            ->live(),
                        Select::make('linked_post_id')
                            ->label('Linked post/page')
                            ->relationship('linkedPost', 'title')
                            ->searchable()
                            ->preload()
                            ->visible(fn (Get $get): bool => in_array($get('link_type'), ['post', 'page'], true)),
                        TextInput::make('route_name')
                            ->visible(fn (Get $get): bool => $get('link_type') === 'route'),
                        TextInput::make('url')
                            ->required()
                            ->helperText('Store the resolved public URL used by the frontend.')
                            ->columnSpanFull(),
                        Select::make('target')
                            ->options([
                                '_self' => 'Same tab',
                                '_blank' => 'New tab',
                            ])
                            ->default('_self')
                            ->required(),
                        TextInput::make('sort_order')
                            ->numeric()
                            ->default(0),
                        Toggle::make('is_active')
                            ->default(true),
                    ])
                    ->columns(2),
            ]);
    }
}
