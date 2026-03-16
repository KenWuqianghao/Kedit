"use client";

import { useRef } from "react";
import type { Project, Keyframe } from "@/lib/types";

interface Props {
  project: Project;
  selectedKeyframe: Keyframe | null;
  onSetStyleReference: (url: string) => void;
  onUploadStyleImage: (file: File) => void;
}

export default function SceneStyleBar({
  project,
  selectedKeyframe,
  onSetStyleReference,
  onUploadStyleImage,
}: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="flex items-center gap-3 px-4 py-2 border-b border-[var(--color-border)] bg-[var(--color-bg-elevated)]">
      <span
        className="text-[10px] font-semibold uppercase tracking-widest text-[var(--color-text-dim)]"
        style={{ fontFamily: "var(--font-display)" }}
      >
        Style Ref
      </span>

      {project.style_reference_url ? (
        <img
          src={project.style_reference_url}
          alt="Style reference"
          className="w-10 h-6 rounded object-cover border border-[var(--color-border)]"
          draggable={false}
        />
      ) : (
        <span className="text-[10px] text-[var(--color-text-dim)] italic">
          None
        </span>
      )}

      {selectedKeyframe && (
        <button
          onClick={() => onSetStyleReference(selectedKeyframe.current_image_url)}
          className="px-2 py-1 rounded text-[10px] text-[var(--color-text-muted)] border border-[var(--color-border)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] transition-colors"
        >
          Use Current Frame
        </button>
      )}

      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onUploadStyleImage(file);
          e.target.value = "";
        }}
        className="hidden"
      />
      <button
        onClick={() => inputRef.current?.click()}
        className="px-2 py-1 rounded text-[10px] text-[var(--color-text-muted)] border border-[var(--color-border)] hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] transition-colors"
      >
        Upload Style Image
      </button>
    </div>
  );
}
