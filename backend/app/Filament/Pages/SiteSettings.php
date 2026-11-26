<?php

namespace App\Filament\Pages;

use App\Models\Setting;
use App\Support\ExternalLink;
use Filament\Actions\Action;
use Filament\Forms\Components\FileUpload;
use Filament\Forms\Components\KeyValue;
use Filament\Forms\Components\Textarea;
use Filament\Forms\Components\TextInput;
use Filament\Forms\Components\Toggle;
use Filament\Notifications\Notification;
use Filament\Pages\Page;
use Filament\Schemas\Components\Actions;
use Filament\Schemas\Components\EmbeddedSchema;
use Filament\Schemas\Components\Form;
use Filament\Schemas\Components\Section;
use Filament\Schemas\Components\Tabs;
use Filament\Schemas\Components\Tabs\Tab;
use Filament\Schemas\Schema;
use Filament\Support\Icons\Heroicon;
use Illuminate\Support\Facades\Gate;

class SiteSettings extends Page
{
    protected string $view = 'filament.pages.site-settings';

    protected static ?string $title = 'Site Settings';

    protected static ?string $navigationLabel = 'Site Settings';

    protected static string|\UnitEnum|null $navigationGroup = 'Configuration';

    protected static string|\BackedEnum|null $navigationIcon = Heroicon::OutlinedCog6Tooth;

    public ?array $data = [];

    public static function canAccess(): bool
    {
        return Gate::allows('manage-system');
    }

    public function mount(): void
    {
        $this->form->fill([
            'site_title' => Setting::value('site_title', 'Pengadilan Negeri Tanah Grogot'),
            'formal_title' => Setting::value('formal_title', 'Mahkamah Agung Republik Indonesia'),
            'tagline' => Setting::value('tagline', 'Transparan, akuntabel, dan responsif untuk layanan peradilan publik.'),
            'hero_title' => Setting::value('hero_title', 'Melayani Transparan, Akuntabel, dan Responsif'),
            'hero_image' => Setting::value('hero_image'),
            'phone' => Setting::value('phone'),
            'email' => Setting::value('email'),
            'address' => Setting::value('address'),
            'service_hours' => Setting::value('service_hours'),
            'service_hours_mon_thu' => Setting::value('service_hours_mon_thu'),
            'break_hours_mon_thu' => Setting::value('break_hours_mon_thu'),
            'service_hours_fri' => Setting::value('service_hours_fri'),
            'break_hours_fri' => Setting::value('break_hours_fri'),
            'office_hours_text' => Setting::value('office_hours_text'),
            'sidebar_notes' => Setting::value('sidebar_notes'),
            'wa_number' => Setting::value('wa_number'),
            'active_case_period' => Setting::value('active_case_period'),
            'theme_tokens' => Setting::value('theme_tokens', []),
            'footer_links' => Setting::value('footer_links', []),
            'footer_layanan_links' => Setting::value('footer_layanan_links', []),
            'footer_aph_links' => Setting::value('footer_aph_links', []),
            'footer_map_embed' => Setting::value('footer_map_embed'),
            'footer_contact_items' => Setting::value('footer_contact_items', []),
            'social_links' => Setting::value('social_links', []),
            'sidebar_links' => Setting::value('sidebar_links', []),
            'rss_sources' => Setting::value('rss_sources', []),
            'youtube_feed_url' => Setting::value('youtube_feed_url'),
            'sipp_schedule_url' => Setting::value('sipp_schedule_url'),
            'integration_toggles' => Setting::value('integration_toggles', []),
            'accessibility_defaults' => Setting::value('accessibility_defaults', []),
            'maklumat_publik_image' => Setting::value('maklumat_publik_image'),
            'maklumat_informasi_image' => Setting::value('maklumat_informasi_image'),
            'maintenance_enabled' => Setting::value('maintenance_enabled', false),
            'maintenance_message' => Setting::value('maintenance_message'),
        ]);
    }

    public function form(Schema $schema): Schema
    {
        return $schema
            ->statePath('data')
            ->components([
                Tabs::make('Site settings')
                    ->persistTabInQueryString('settings-tab')
                    ->tabs([
                        Tab::make('General')
                            ->schema([
                                Section::make('Site identity')
                                    ->schema([
                                        TextInput::make('site_title')->required(),
                                        TextInput::make('formal_title')->required(),
                                        TextInput::make('tagline'),
                                        TextInput::make('hero_title'),
                                        FileUpload::make('hero_image')
                                            ->disk('public')
                                            ->directory('settings/hero')
                                            ->image()
                                            ->visibility('public')
                                            ->helperText('Gambar banner utama di halaman depan.'),
                                        TextInput::make('active_case_period')
                                            ->helperText('Used by homepage case highlights.'),
                                    ])
                                    ->columns(2),
                                Section::make('Contact & accessibility')
                                    ->schema([
                                        TextInput::make('phone'),
                                        TextInput::make('email')->email(),
                                        TextInput::make('service_hours'),
                                        TextInput::make('service_hours_mon_thu')
                                            ->label('Service Hours Mon-Thu'),
                                        TextInput::make('break_hours_mon_thu')
                                            ->label('Break Hours Mon-Thu'),
                                        TextInput::make('service_hours_fri')
                                            ->label('Service Hours Fri'),
                                        TextInput::make('break_hours_fri')
                                            ->label('Break Hours Fri'),
                                        TextInput::make('wa_number')
                                            ->label('WhatsApp number'),
                                        Textarea::make('address')
                                            ->rows(3)
                                            ->columnSpanFull(),
                                        KeyValue::make('accessibility_defaults')
                                            ->keyLabel('Setting')
                                            ->valueLabel('Value')
                                            ->columnSpanFull(),
                                    ])
                                    ->columns(2),
                            ]),
                        Tab::make('Footer')
                            ->schema([
                                Section::make('Theme & footer')
                                    ->schema([
                                        KeyValue::make('theme_tokens')
                                            ->label('Theme tokens')
                                            ->keyLabel('Token')
                                            ->valueLabel('Value'),
                                        KeyValue::make('footer_links')
                                            ->keyLabel('Label')
                                            ->valueLabel('URL'),
                                        KeyValue::make('footer_aph_links')
                                            ->keyLabel('Instansi')
                                            ->valueLabel('URL'),
                                        KeyValue::make('footer_layanan_links')
                                            ->keyLabel('Layanan')
                                            ->valueLabel('URL'),
                                        KeyValue::make('footer_contact_items')
                                            ->keyLabel('Label')
                                            ->valueLabel('Value'),
                                        KeyValue::make('social_links')
                                            ->keyLabel('Platform')
                                            ->valueLabel('URL'),
                                        Textarea::make('footer_map_embed')
                                            ->rows(6)
                                            ->columnSpanFull(),
                                    ])
                                    ->columns(2),
                            ]),
                        Tab::make('Sidebar')
                            ->schema([
                                Section::make('Sidebar panels')
                                    ->schema([
                                        Textarea::make('office_hours_text')
                                            ->rows(3)
                                            ->columnSpanFull(),
                                        Textarea::make('sidebar_notes')
                                            ->rows(3)
                                            ->columnSpanFull(),
                                        KeyValue::make('sidebar_links')
                                            ->keyLabel('Label')
                                            ->valueLabel('URL')
                                            ->columnSpanFull(),
                                    ]),
                            ]),
                        Tab::make('Maklumat')
                            ->schema([
                                Section::make('Maklumat assets')
                                    ->schema([
                                        FileUpload::make('maklumat_publik_image')
                                            ->disk('public')
                                            ->directory('settings/maklumat')
                                            ->image()
                                            ->visibility('public'),
                                        FileUpload::make('maklumat_informasi_image')
                                            ->disk('public')
                                            ->directory('settings/maklumat')
                                            ->image()
                                            ->visibility('public'),
                                    ]),
                            ]),
                        Tab::make('Integrations')
                            ->schema([
                                Section::make('Integration sources')
                                    ->schema([
                                        KeyValue::make('rss_sources')
                                            ->keyLabel('Source name')
                                            ->valueLabel('Feed URL'),
                                        TextInput::make('youtube_feed_url')
                                            ->url(),
                                        TextInput::make('sipp_schedule_url')
                                            ->url(),
                                        KeyValue::make('integration_toggles')
                                            ->keyLabel('Integration')
                                            ->valueLabel('Enabled (true/false)'),
                                    ])
                                    ->columns(2),
                            ]),
                        Tab::make('Pemeliharaan')
                            ->schema([
                                Section::make('Mode Pemeliharaan')
                                    ->schema([
                                        Toggle::make('maintenance_enabled')
                                            ->label('Aktifkan mode pemeliharaan')
                                            ->helperText('Menampilkan halaman pemeliharaan untuk pengunjung.'),
                                        Textarea::make('maintenance_message')
                                            ->label('Pesan pemeliharaan')
                                            ->rows(3)
                                            ->nullable()
                                            ->helperText('Pesan khusus yang ditampilkan di halaman pemeliharaan. Kosongkan untuk pesan default.')
                                            ->columnSpanFull(),
                                    ]),
                            ]),
                    ]),
            ]);
    }

    public function content(Schema $schema): Schema
    {
        return $schema
            ->components([
                Form::make([EmbeddedSchema::make('form')])
                    ->id('settings-form')
                    ->livewireSubmitHandler('save')
                    ->footer([
                        Actions::make([
                            Action::make('save')
                                ->label('Save settings')
                                ->submit('save'),
                        ]),
                    ]),
            ]);
    }

    public function save(): void
    {
        $payload = $this->form->getState();

        foreach ($payload as $key => $value) {
            if ($key === 'accessibility_defaults' && is_array($value) && array_is_list($value)) {
                $value = collect($value)
                    ->filter(fn ($item) => is_array($item) && isset($item['key'], $item['value']))
                    ->mapWithKeys(fn ($item) => [$item['key'] => $item['value']])
                    ->all();
            }

            ExternalLink::validateLinkSettingValue($key, $value);

            Setting::query()->updateOrCreate(
                ['key' => $key],
                [
                    'group' => match ($key) {
                        'theme_tokens' => 'theme',
                        'footer_links', 'footer_aph_links', 'footer_layanan_links', 'footer_contact_items', 'footer_map_embed', 'social_links' => 'footer',
                        'office_hours_text', 'sidebar_notes', 'sidebar_links' => 'sidebar',
                        'maklumat_publik_image', 'maklumat_informasi_image' => 'maklumat',
                        'rss_sources', 'youtube_feed_url', 'sipp_schedule_url', 'integration_toggles' => 'integrations',
                        'accessibility_defaults' => 'accessibility',
                        'status_page_enabled', 'status_page_token' => 'status',
                        default => 'general',
                    },
                    'value' => is_array($value) ? json_encode($value, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE) : $value,
                    'is_public' => true,
                ]
            );
        }

        Notification::make()
            ->success()
            ->title('Settings saved')
            ->send();
    }
}
