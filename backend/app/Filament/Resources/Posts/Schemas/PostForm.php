<?php

namespace App\Filament\Resources\Posts\Schemas;

use App\Filament\Support\RichEditorToolbar;
use Filament\Forms\Components\DateTimePicker;
use Filament\Forms\Components\FileUpload;
use Filament\Forms\Components\Repeater;
use Filament\Forms\Components\RichEditor;
use Filament\Forms\Components\Select;
use Filament\Forms\Components\Textarea;
use Filament\Forms\Components\TextInput;
use Filament\Forms\Components\Toggle;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Components\Utilities\Get;
use Filament\Schemas\Schema;

class PostForm
{
    public static function configure(Schema $schema): Schema
    {
        return $schema
            ->components([
                Section::make('Publication')
                    ->schema([
                        TextInput::make('title')
                            ->required()
                            ->maxLength(255),
                        TextInput::make('slug')
                            ->required()
                            ->maxLength(255)
                            ->helperText('Use a unique public URL slug.'),
                        Select::make('type_category')
                            ->label('Category')
                            ->options([
                                'berita' => 'Berita',
                                'pengumuman' => 'Pengumuman',
                                'prestasi' => 'Prestasi',
                                'maklumat' => 'Maklumat',
                                'lelang' => 'Lelang',
                                'relaas' => 'Relaas',
                            ])
                            ->required(),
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
                        Toggle::make('sync_to_gallery')
                            ->label('Sync media to gallery'),
                    ])
                    ->columns(2),
                Section::make('Content')
                    ->schema([
                        Textarea::make('excerpt')
                            ->rows(3)
                            ->maxLength(500)
                            ->columnSpanFull(),
                        RichEditor::make('content')
                            ->toolbarButtons(RichEditorToolbar::buttons())
                            ->fileAttachmentsDisk('public')
                            ->fileAttachmentsDirectory('posts/editor')
                            ->fileAttachmentsVisibility('public')
                            ->helperText('Use tables, attachments, and embeds here, then validate the article with Live Preview before publishing.')
                            ->columnSpanFull(),
                        TextInput::make('video_url')
                            ->label('Hero video URL')
                            ->url()
                            ->columnSpanFull(),
                    ])
                    ->columns(2),
                Section::make('Featured media')
                    ->schema([
                        FileUpload::make('featured_image_path')
                            ->label('Featured image')
                            ->disk('public')
                            ->directory('posts/featured')
                            ->image()
                            ->visibility('public')
                            ->imageEditor(),
                    ]),
                Section::make('Post media')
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
                                TextInput::make('title')
                                    ->maxLength(255),
                                FileUpload::make('file_path')
                                    ->disk('public')
                                    ->directory('posts/media')
                                    ->visibility('public')
                                    ->visible(fn (Get $get): bool => in_array($get('media_type'), ['image', 'video_upload'], true)),
                                TextInput::make('embed_url')
                                    ->label('Embed URL')
                                    ->url()
                                    ->visible(fn (Get $get): bool => $get('media_type') === 'video_embed'),
                                TextInput::make('caption')
                                    ->maxLength(255),
                                TextInput::make('alt_text')
                                    ->maxLength(255),
                                TextInput::make('mime_type')
                                    ->maxLength(255),
                                TextInput::make('size')
                                    ->numeric(),
                                TextInput::make('sort_order')
                                    ->numeric()
                                    ->default(0),
                            ])
                            ->defaultItems(0)
                            ->columns(2)
                            ->helperText('Use the move controls to keep gallery and attachment order aligned with the public page.')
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
