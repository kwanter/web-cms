<?php

namespace App\Filament\Resources\Posts\Pages;

use App\Filament\Resources\Posts\PostResource;
use Filament\Actions\Action;
use Filament\Actions\DeleteAction;
use Filament\Resources\Pages\EditRecord;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;

class EditPost extends EditRecord
{
    protected static string $resource = PostResource::class;

    protected function getHeaderActions(): array
    {
        return [
            Action::make('preview')
                ->label('Live Preview')
                ->icon('heroicon-o-eye')
                ->url(fn (): string => $this->previewUrl())
                ->openUrlInNewTab(),
            DeleteAction::make(),
        ];
    }

    protected function mutateFormDataBeforeSave(array $data): array
    {
        $data['post_type'] = 'post';
        $data['slug'] = $data['slug'] ?: Str::slug($data['title']);
        $data['author_id'] ??= auth()->id();

        if (($data['status'] ?? null) === 'published' && blank($data['published_at'] ?? null)) {
            $data['published_at'] = now();
        }

        return $data;
    }

    protected function previewUrl(): string
    {
        $signedApiUrl = URL::temporarySignedRoute(
            'api.v1.public.previews.posts',
            now()->addMinutes(30),
            ['post' => $this->record]
        );

        $query = parse_url($signedApiUrl, PHP_URL_QUERY);
        $frontend = rtrim((string) config('services.frontend.url'), '/');

        return "{$frontend}/preview/posts/{$this->record->getKey()}?{$query}";
    }
}
