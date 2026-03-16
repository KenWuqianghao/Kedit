"use client";

import type { BrushMode } from "@/lib/types";
import clsx from "clsx";
import Spinner from "@/components/ui/Spinner";

interface Props {
  brushMode: BrushMode;
  onBrushModeChange: (m: BrushMode) => void;
  brushSize: number;
  onBrushSizeChange: (s: number) => void;
  prompt: string;
  onPromptChange: (p: string) => void;
  onClear: () => void;
  onApply: () => void;
  generating: boolean;
}

export default function BrushToolbar({
  brushMode,
  onBrushModeChange,
  brushSize,
  onBrushSizeChange,
  prompt,
  onPromptChange,
  onClear,
  onApply,
  generating,
}: Props) {
  return (
    <div className="flex items-center gap-3 px-3 py-2 bg-[var(--color-bg-elevated)] border border-[var(--color-border)] rounded-lg">
      <div className="flex rounded-md overflow-hidden border border-[var(--color-border)]">
        {(["inpaint", "concept"] as const).map((m) => (
          <button
            key={m}
            onClick={() => onBrushModeChange(m)}
            className={clsx(
              "px-3 py-1.5 text-xs font-medium transition-colors capitalize",
              brushMode === m
                ? m === "inpaint"
                  ? "bg-[var(--color-danger-muted)] text-[var(--color-inpaint)]"
                  : "bg-[var(--color-accent-muted)] text-[var(--color-concept)]"
                : "text-[var(--color-text-dim)] hover:text-[var(--color-text)]",
            )}
          >
            {m === "inpaint" ? "Inpaint" : "Sketch"}
          </button>
        ))}
      </div>

      <div className="flex items-center gap-2">
        <span className="text-[10px] text-[var(--color-text-dim)] font-mono w-5 text-right">
          {brushSize}
        </span>
        <input
          type="range"
          min={4}
          max={60}
          value={brushSize}
          onChange={(e) => onBrushSizeChange(Number(e.target.value))}
          className="w-20"
        />
      </div>

      <div className="h-4 w-px bg-[var(--color-border)]" />

      <input
        type="text"
        value={prompt}
        onChange={(e) => onPromptChange(e.target.value)}
        placeholder={
          brushMode === "inpaint"
            ? "Describe what to fill…"
            : "Describe the sketch concept…"
        }
        className="flex-1 min-w-0 px-3 py-1.5 rounded-md bg-[var(--color-bg-surface)] border border-[var(--color-border)] text-xs placeholder:text-[var(--color-text-dim)] focus:outline-none focus:border-[var(--color-accent)] transition-colors"
      />

      <button
        onClick={onClear}
        disabled={generating}
        className="px-3 py-1.5 rounded-md text-xs text-[var(--color-text-dim)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg-hover)] disabled:opacity-40 transition-colors"
      >
        Clear
      </button>

      <button
        onClick={onApply}
        disabled={generating || !prompt.trim()}
        className={clsx(
          "flex items-center gap-1.5 px-4 py-1.5 rounded-md text-xs font-medium text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed",
          brushMode === "inpaint"
            ? "bg-[var(--color-inpaint)] hover:brightness-110"
            : "bg-[var(--color-concept)] hover:brightness-110",
        )}
      >
        {generating && <Spinner size={12} />}
        {generating ? "Generating…" : "Apply AI"}
      </button>
    </div>
  );
}
