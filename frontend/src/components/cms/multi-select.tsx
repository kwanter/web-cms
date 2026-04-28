'use client';

import { X } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';

interface MultiSelectProps {
  options: Array<{ id: number; label: string }>;
  selected: number[];
  onChange: (selected: number[]) => void;
}

export function MultiSelect({ options, selected, onChange }: MultiSelectProps) {
  const [isOpen, setIsOpen] = useState(false);

  const toggleOption = (id: number) => {
    if (selected.includes(id)) {
      onChange(selected.filter((s) => s !== id));
    } else {
      onChange([...selected, id]);
    }
  };

  const removeOption = (id: number) => {
    onChange(selected.filter((s) => s !== id));
  };

  const selectedOptions = options.filter((opt) => selected.includes(opt.id));

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-1">
        {selectedOptions.map((opt) => (
          <Badge key={opt.id} variant="secondary" className="gap-1">
            {opt.label}
            <button
              type="button"
              onClick={() => removeOption(opt.id)}
              className="hover:bg-muted-foreground/20 rounded"
            >
              <X className="h-3 w-3" />
            </button>
          </Badge>
        ))}
      </div>

      <div className="relative">
        <Button
          size="sm"
          variant="outline"
          onClick={() => setIsOpen(!isOpen)}
          className="w-full justify-between"
        >
          Select options
          <span className="ml-2">{selected.length} selected</span>
        </Button>

        {isOpen && (
          <div className="absolute z-10 w-full mt-1 bg-background border rounded-md shadow-lg max-h-48 overflow-y-auto">
            {options.map((opt) => (
              <label
                key={opt.id}
                className="flex items-center gap-2 px-3 py-2 hover:bg-muted cursor-pointer"
              >
                <input
                  type="checkbox"
                  checked={selected.includes(opt.id)}
                  onChange={() => toggleOption(opt.id)}
                  className="rounded border-input"
                />
                {opt.label}
              </label>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}