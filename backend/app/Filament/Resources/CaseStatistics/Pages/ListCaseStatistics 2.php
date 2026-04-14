<?php

namespace App\Filament\Resources\CaseStatistics\Pages;

use App\Filament\Resources\CaseStatistics\CaseStatisticResource;
use Filament\Actions\CreateAction;
use Filament\Resources\Pages\ListRecords;

class ListCaseStatistics extends ListRecords
{
    protected static string $resource = CaseStatisticResource::class;

    protected function getHeaderActions(): array
    {
        return [
            CreateAction::make(),
        ];
    }
}
