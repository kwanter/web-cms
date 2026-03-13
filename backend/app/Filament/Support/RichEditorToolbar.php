<?php

namespace App\Filament\Support;

class RichEditorToolbar
{
    public static function buttons(): array
    {
        return [
            ['h1', 'h2', 'h3'],
            ['bold', 'italic', 'underline', 'strike', 'highlight', 'textColor', 'link'],
            ['alignStart', 'alignCenter', 'alignEnd'],
            ['blockquote', 'codeBlock', 'bulletList', 'orderedList'],
            [
                'table',
                'tableAddColumnBefore',
                'tableAddColumnAfter',
                'tableDeleteColumn',
                'tableAddRowBefore',
                'tableAddRowAfter',
                'tableDeleteRow',
                'tableMergeCells',
                'tableSplitCell',
                'tableToggleHeaderRow',
                'tableToggleHeaderCell',
                'tableDelete',
            ],
            ['attachFiles', 'undo', 'redo'],
        ];
    }
}
