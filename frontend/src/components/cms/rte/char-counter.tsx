export interface CharCounterProps {
  wordCount: number;
  charCount: number;
}

export function CharCounter({ wordCount, charCount }: CharCounterProps) {
  return (
    <div className="flex items-center justify-between px-4 py-2 border-t text-xs text-muted-foreground">
      <span>{wordCount.toLocaleString("id-ID")} kata | {charCount.toLocaleString("id-ID")} karakter</span>
      <span>
        {wordCount > 0
          ? `${Math.ceil(wordCount / 200)} menit baca`
          : ""}
      </span>
    </div>
  );
}
