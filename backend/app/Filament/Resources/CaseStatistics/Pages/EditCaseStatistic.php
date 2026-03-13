<?php

namespace App\Filament\Resources\CaseStatistics\Pages;

use App\Filament\Resources\CaseStatistics\CaseStatisticResource;
use Filament\Actions\DeleteAction;
use Filament\Resources\Pages\EditRecord;

class EditCaseStatistic extends EditRecord
{
    protected static string $resource = CaseStatisticResource::class;

    protected function getHeaderActions(): array
    {
        return [
            DeleteAction::make(),
        ];
    }
}
