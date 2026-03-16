"use client";

import { useState, useCallback } from "react";
import type { Keyframe } from "@/lib/types";
import clsx from "clsx";

interface Props {
  keyframes: Keyframe[];
  selectedId: string | null;
  onSelect: (kf: Keyframe) => void;
  onDescriptionUpdate?: (keyframeId: string, description: string) => void;
}

export default function KeyframeTimeline({ keyframes, selectedId, onSelect, onDescriptionUpdate }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValue, setEditValue] = useState("");

  const startEdit = useCallback((kf: Keyframe) => {
    setEditingId(kf.id);
    setEditValue(kf.scene_description || "");
  }, []);

  const commitEdit = useCallback(() => {
    if (editingId && onDescriptionUpdate) {
      onDescriptionUpdate(editingId, editValue);
    }
    setEditingId(null);
  }, [editingId, editValue, onDescriptionUpdate]);

  if (keyframes.length === 0) {
    return (
      <div className="flex items-center justify-center h-full text-[var(--color-text-dim)] text-xs">
        Upload keyframes to get started
      </div>
    );
  }

  return (
    <div className="flex items-start gap-2 px-4 py-2 overflow-x-auto h-full">
      {keyframes.map((kf, i) => (
        <div key={kf.id} className="shrink-0 flex flex-col items-center gap-1">
          <button
            onClick={() => onSelect(kf)}
            className={clsx(
              "relative shrink-0 rounded-lg overflow-hidden border-2 transition-all",
              "hover:border-[var(--color-border-bright)]",
              kf.id === selectedId
                ? "border-[var(--color-accent)] shadow-[0_0_12px_rgba(99,102,241,0.3)]"
                : "border-[var(--color-border)]",
            )}
          >
            <img
              src={kf.current_image_url}
              alt={`Frame ${i + 1}`}
              className="w-24 h-14 object-cover"
              draggable={false}
            />
            <span className="absolute bottom-0.5 right-1 text-[10px] font-mono text-white/70 bg-black/50 px-1 rounded">
              {i + 1}
            </span>
            {kf.history.length > 0 && (
              <span className="absolute top-0.5 left-1 w-1.5 h-1.5 rounded-full bg-[var(--color-accent)]" />
            )}
          </button>

          {editingId === kf.id ? (
            <input
              autoFocus
              value={editValue}
              onChange={(e) => setEditValue(e.target.value)}
              onBlur={commitEdit}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitEdit();
                if (e.key === "Escape") setEditingId(null);
              }}
              className="w-24 px-1 py-0.5 text-[9px] rounded bg-[var(--color-bg-surface)] border border-[var(--color-accent)] text-[var(--color-text)] focus:outline-none text-center"
              placeholder="Scene desc…"
            />
          ) : (
            <button
              onClick={() => startEdit(kf)}
              className="w-24 text-[9px] text-[var(--color-text-dim)] hover:text-[var(--color-text-muted)] truncate transition-colors text-center"
              title={kf.scene_description || "Click to add scene description"}
            >
              {kf.scene_description || "—"}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
