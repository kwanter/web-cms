'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface SizeRangeSliderProps {
  min?: number;
  max?: number;
  onChange: (min: number | undefined, max: number | undefined) => void;
}

export function SizeRangeSlider({ min, max, onChange }: SizeRangeSliderProps) {
  const [minSize, setMinSize] = useState(min?.toString() || '');
  const [maxSize, setMaxSize] = useState(max?.toString() || '');

  const handleApply = () => {
    onChange(
      minSize ? parseFloat(minSize) : undefined,
      maxSize ? parseFloat(maxSize) : undefined
    );
  };

  const handleClear = () => {
    setMinSize('');
    setMaxSize('');
    onChange(undefined, undefined);
  };

  return (
    <div className="space-y-2">
      <div className="flex gap-2 items-center">
        <div className="flex-1">
          <Label htmlFor="min-size">Min (MB)</Label>
          <Input
            id="min-size"
            type="number"
            min="0"
            max="100"
            step="1"
            value={minSize}
            onChange={(e) => setMinSize(e.target.value)}
            placeholder="0"
          />
        </div>

        <span className="mt-6">-</span>

        <div className="flex-1">
          <Label htmlFor="max-size">Max (MB)</Label>
          <Input
            id="max-size"
            type="number"
            min="0"
            max="100"
            step="1"
            value={maxSize}
            onChange={(e) => setMaxSize(e.target.value)}
            placeholder="100"
          />
        </div>
      </div>

      <div className="flex gap-2">
        <Button size="sm" variant="outline" onClick={handleClear}>
          Clear
        </Button>
        <Button size="sm" onClick={handleApply}>
          Apply
        </Button>
      </div>
    </div>
  );
}