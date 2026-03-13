<?php

namespace App\Filament\Resources\GalleryItems\Schemas;

use Filament\Forms\Components\DateTimePicker;
use Filament\Forms\Components\FileUpload;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Forms\Components\Toggle;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Components\Utilities\Get;
use Filament\Schemas\Schema;

class GalleryItemForm
{
    public static function configure(Schema $schema): Schema
    {
        return $schema
            ->components([
                Section::make('Gallery item')
                    ->schema([
                        TextInput::make('title')
                            ->required(),
                        Select::make('media_type')
                            ->options([
                                'image' => 'Image',
                                'video_upload' => 'Video upload',
                                'youtube_embed' => 'YouTube embed',
                            ])
                            ->required()
                            ->default('image')
                            ->live(),
                        FileUpload::make('file_path')
                            ->disk('public')
                            ->directory('gallery/items')
                            ->visibility('public')
                            ->visible(fn (Get $get): bool => in_array($get('media_type'), ['image', 'video_upload'], true)),
                        FileUpload::make('thumbnail_path')
                            ->disk('public')
                            ->directory('gallery/thumbnails')
                            ->visibility('public')
                            ->image(),
                        TextInput::make('embed_url')
                            ->url()
                            ->visible(fn (Get $get): bool => $get('media_type') === 'youtube_embed'),
                        Select::make('source_post_id')
                            ->relationship('sourcePost', 'title')
                            ->searchable()
                            ->preload(),
                        DateTimePicker::make('published_at')
                            ->seconds(false),
                        TextInput::make('sort_order')
                            ->numeric()
                            ->default(0),
                        Toggle::make('is_featured')
                            ->default(false),
                        Toggle::make('is_active')
                            ->default(true),
                    ])
                    ->columns(2),
            ]);
    }
}
