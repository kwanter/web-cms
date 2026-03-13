<?php

namespace App\Filament\Resources\Pages\Schemas;

use App\Filament\Support\RichEditorToolbar;
use Filament\Forms\Components\DateTimePicker;
use Filament\Forms\Components\FileUpload;
use Filament\Forms\Components\Repeater;
use Filament\Forms\Components\RichEditor;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\TextInput;
use Filament\Forms\Components\Textarea;
use Filament\Forms\Components\Toggle;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Components\Utilities\Get;
use Filament\Schemas\Schema;

class PageForm
{
    public static function configure(Schema $schema): Schema
    {
        return $schema
            ->components([
                Section::make('Page')
                    ->schema([
                        TextInput::make('title')
                            ->required()
                            ->maxLength(255),
                        TextInput::make('slug')
                            ->required()
                            ->maxLength(255),
                        Select::make('status')
                            ->options([
                                'draft' => 'Draft',
                                'scheduled' => 'Scheduled',
                                'published' => 'Published',
                            ])
                            ->default('draft')
                            ->required(),
                        DateTimePicker::make('published_at')
                            ->seconds(false),
                        Select::make('author_id')
                            ->relationship('author', 'name')
                            ->searchable()
                            ->preload(),
                        Toggle::make('is_featured')
                            ->label('Feature on homepage'),
                    ])
                    ->columns(2),
                Section::make('Body')
                    ->schema([
                        Textarea::make('excerpt')
                            ->rows(3)
                            ->maxLength(500)
                            ->columnSpanFull(),
                        RichEditor::make('content')
                            ->toolbarButtons(RichEditorToolbar::buttons())
                            ->fileAttachmentsDisk('public')
                            ->fileAttachmentsDirectory('pages/editor')
                            ->fileAttachmentsVisibility('public')
                            ->helperText('Supports formatted content, tables, embedded attachments, and should always be checked with Live Preview.')
                            ->columnSpanFull(),
                        FileUpload::make('featured_image_path')
                            ->label('Featured image')
                            ->disk('public')
                            ->directory('pages/featured')
                            ->visibility('public')
                            ->image()
                            ->imageEditor(),
                    ]),
                Section::make('Attachments')
                    ->schema([
                        Repeater::make('media')
                            ->relationship('media')
                            ->orderColumn('sort_order')
                            ->reorderableWithButtons()
                            ->schema([
                                Select::make('media_type')
                                    ->options([
                                        'image' => 'Image',
                                        'video_upload' => 'Video upload',
                                        'video_embed' => 'Video embed',
                                    ])
                                    ->default('image')
                                    ->required()
                                    ->live(),
                                TextInput::make('title'),
                                FileUpload::make('file_path')
                                    ->disk('public')
                                    ->directory('pages/media')
                                    ->visibility('public')
                                    ->visible(fn (Get $get): bool => in_array($get('media_type'), ['image', 'video_upload'], true)),
                                TextInput::make('embed_url')
                                    ->url()
                                    ->visible(fn (Get $get): bool => $get('media_type') === 'video_embed'),
                                TextInput::make('caption'),
                                TextInput::make('sort_order')
                                    ->numeric()
                                    ->default(0),
                            ])
                            ->defaultItems(0)
                            ->columns(2)
                            ->helperText('Use the move controls to order attachments the same way they should appear on the public page.')
                            ->columnSpanFull(),
                    ]),
                Section::make('SEO')
                    ->schema([
                        TextInput::make('seo_title')
                            ->maxLength(255),
                        Textarea::make('seo_description')
                            ->rows(3)
                            ->maxLength(500),
                    ])
                    ->columns(2),
            ]);
    }
}
