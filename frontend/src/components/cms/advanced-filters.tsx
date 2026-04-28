'use client';

import { Filter, X } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';

import { DateRangePicker } from './date-range-picker';
import { MultiSelect } from './multi-select';
import { SizeRangeSlider } from './size-range-slider';

import type { AdminCollection, AdminUser, MediaFileFilters } from '@/lib/cms-admin-types';

interface AdvancedFiltersProps {
  filters: MediaFileFilters;
  collections: AdminCollection[];
  uploaders: AdminUser[];
  onFiltersChange: (filters: MediaFileFilters) => void;
}

export function AdvancedFilters({
  filters,
  collections,
  uploaders,
  onFiltersChange,
}: AdvancedFiltersProps) {
  const [isOpen, setIsOpen] = useState(false);

  const getActiveFilterCount = () => {
    let count = 0;
    if (filters.date_from || filters.date_to) count++;
    if (filters.size_min !== undefined || filters.size_max !== undefined) count++;
    if (filters.uploader) count++;
    if (filters.collections && filters.collections.length > 0) count++;
    if (filters.favorites) count++;
    return count;
  };

  const handleClearFilters = () => {
    onFiltersChange({});
  };

  const updateFilter = (key: keyof MediaFileFilters, value: unknown) => {
    onFiltersChange({ ...filters, [key]: value });
  };

  return (
    <div className="space-y-2">
      <Button
        variant="outline"
        size="sm"
        onClick={() => setIsOpen(!isOpen)}
        className="relative"
      >
        <Filter className="h-4 w-4 mr-2" />
        Advanced Filters
        {getActiveFilterCount() > 0 && (
          <Badge variant="secondary" className="ml-2">
            {getActiveFilterCount()}
          </Badge>
        )}
      </Button>

      {isOpen && (
        <div className="p-4 border rounded-lg space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Advanced Filters</h3>
            <Button variant="ghost" size="sm" onClick={handleClearFilters}>
              <X className="h-4 w-4 mr-1" />
              Clear All
            </Button>
          </div>

          <Separator />

          <div>
            <h4 className="text-sm font-medium mb-2">Upload Date</h4>
            <DateRangePicker
              fromDate={filters.date_from}
              toDate={filters.date_to}
              onChange={(from, to) => {
                updateFilter('date_from', from);
                updateFilter('date_to', to);
              }}
            />
          </div>

          <div>
            <h4 className="text-sm font-medium mb-2">File Size</h4>
            <SizeRangeSlider
              min={filters.size_min}
              max={filters.size_max}
              onChange={(min, max) => {
                updateFilter('size_min', min);
                updateFilter('size_max', max);
              }}
            />
          </div>

          <div>
            <h4 className="text-sm font-medium mb-2">Uploader</h4>
            <select
              className="flex w-full border rounded px-3 py-2 text-sm"
              value={filters.uploader?.toString() || ''}
              onChange={(e) =>
                updateFilter('uploader', e.target.value ? parseInt(e.target.value) : undefined)
              }
            >
              <option value="">All uploaders</option>
              {uploaders.map((uploader) => (
                <option key={uploader.id} value={uploader.id.toString()}>
                  {uploader.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <h4 className="text-sm font-medium mb-2">Collections</h4>
            <MultiSelect
              options={collections.map((c) => ({ id: c.id, label: c.name }))}
              selected={filters.collections || []}
              onChange={(selected) => updateFilter('collections', selected)}
            />
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="favorites"
              checked={filters.favorites || false}
              onChange={(e) => updateFilter('favorites', e.target.checked || undefined)}
              className="rounded border-input"
            />
            <label htmlFor="favorites" className="text-sm cursor-pointer">
              Favorites only
            </label>
          </div>
        </div>
      )}
    </div>
  );
}