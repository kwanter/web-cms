<?php

namespace App\Filament\Resources\Pages\Pages;

use App\Filament\Resources\Pages\PageResource;
use Filament\Actions\Action;
use Filament\Actions\DeleteAction;
use Filament\Resources\Pages\EditRecord;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;

class EditPage extends EditRecord
{
    protected static string $resource = PageResource::class;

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
        $data['post_type'] = 'page';
        $data['type_category'] = null;
        $data['sync_to_gallery'] = false;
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
            'api.v1.public.previews.pages',
            now()->addMinutes(30),
            ['post' => $this->record]
        );

        $query = parse_url($signedApiUrl, PHP_URL_QUERY);
        $frontend = rtrim((string) config('services.frontend.url'), '/');

        return "{$frontend}/preview/pages/{$this->record->getKey()}?{$query}";
    }
}
