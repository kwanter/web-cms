'use client';

import { useState } from 'react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface DateRangePickerProps {
  fromDate?: string;
  toDate?: string;
  onChange: (from: string | undefined, to: string | undefined) => void;
}

export function DateRangePicker({ fromDate, toDate, onChange }: DateRangePickerProps) {
  const [from, setFrom] = useState(fromDate || '');
  const [to, setTo] = useState(toDate || '');

  const handleApply = () => {
    onChange(from || undefined, to || undefined);
  };

  const handleClear = () => {
    setFrom('');
    setTo('');
    onChange(undefined, undefined);
  };

  return (
    <div className="space-y-2">
      <div className="flex gap-2">
        <div className="flex-1">
          <Label htmlFor="from-date">From</Label>
          <Input
            id="from-date"
            type="date"
            value={from}
            onChange={(e) => setFrom(e.target.value)}
          />
        </div>

        <div className="flex-1">
          <Label htmlFor="to-date">To</Label>
          <Input
            id="to-date"
            type="date"
            value={to}
            onChange={(e) => setTo(e.target.value)}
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