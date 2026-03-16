"use client";

import type { Sticker } from "@/lib/types";
import { useRef } from "react";

interface Props {
  stickers: Sticker[];
  onUpload: (file: File, name: string) => void;
  disabled?: boolean;
}

export default function StickerPalette({ stickers, onUpload, disabled }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const name = prompt("Sticker name:", file.name.replace(/\.[^.]+$/, ""));
    if (!name) return;
    onUpload(file, name);
    e.target.value = "";
  };

  return (
    <div className="flex flex-col h-full">
      <div className="px-3 py-2.5 border-b border-[var(--color-border)]">
        <h3
          className="text-xs font-semibold uppercase tracking-widest text-[var(--color-text-dim)]"
          style={{ fontFamily: "var(--font-display)" }}
        >
          Stickers
        </h3>
      </div>

      <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
        {stickers.map((s) => (
          <div
            key={s.id}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData("application/kedit-sticker", JSON.stringify(s));
              e.dataTransfer.effectAllowed = "copy";
            }}
            className="group flex items-center gap-2 p-1.5 rounded-md border border-transparent hover:border-[var(--color-border)] hover:bg-[var(--color-bg-hover)] cursor-grab active:cursor-grabbing transition-all"
          >
            <img
              src={s.reference_image_url}
              alt={s.name}
              className="w-10 h-10 rounded object-cover bg-[var(--color-bg-surface)]"
              draggable={false}
            />
            <span className="text-xs text-[var(--color-text-muted)] group-hover:text-[var(--color-text)] truncate transition-colors">
              {s.name}
            </span>
          </div>
        ))}
        {stickers.length === 0 && (
          <p className="text-[10px] text-[var(--color-text-dim)] text-center py-4">
            No stickers yet
          </p>
        )}
      </div>

      <div className="p-2 border-t border-[var(--color-border)]">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          onChange={handleFile}
          className="hidden"
        />
        <button
          onClick={() => inputRef.current?.click()}
          disabled={disabled}
          className="w-full py-2 rounded-md border border-dashed border-[var(--color-border)] text-xs text-[var(--color-text-dim)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] disabled:opacity-40 transition-colors"
        >
          + Upload Sticker
        </button>
      </div>
    </div>
  );
}
