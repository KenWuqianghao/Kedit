"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { createProject, listProjects } from "@/lib/api";
import type { ProjectSummary } from "@/lib/types";
import { toast } from "sonner";

export default function HomePage() {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [name, setName] = useState("");
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      setProjects(await listProjects());
    } catch {
      toast.error("Failed to load projects");
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async () => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setCreating(true);
    try {
      const p = await createProject(trimmed);
      setName("");
      router.push(`/projects/${p.id}`);
    } catch {
      toast.error("Failed to create project");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="flex items-center justify-center min-h-screen p-8">
      <div className="w-full max-w-xl space-y-8">
        <div className="space-y-2 text-center">
          <h1
            className="text-4xl font-bold tracking-tight"
            style={{ fontFamily: "var(--font-display)" }}
          >
            Kedit
          </h1>
          <p className="text-[var(--color-text-muted)] text-sm">
            AI-powered keyframe editor — stickers, inpainting, and concept
            sketches
          </p>
        </div>

        <div className="flex gap-3">
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleCreate()}
            placeholder="New project name…"
            className="flex-1 px-4 py-2.5 rounded-lg bg-[var(--color-bg-surface)] border border-[var(--color-border)] text-sm placeholder:text-[var(--color-text-dim)] focus:outline-none focus:border-[var(--color-accent)] transition-colors"
          />
          <button
            onClick={handleCreate}
            disabled={creating || !name.trim()}
            className="px-5 py-2.5 rounded-lg bg-[var(--color-accent)] text-white text-sm font-medium hover:bg-[var(--color-accent-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {creating ? "Creating…" : "Create"}
          </button>
        </div>

        {projects.length > 0 && (
          <div className="space-y-2">
            <h2 className="text-xs font-medium uppercase tracking-widest text-[var(--color-text-dim)]">
              Recent Projects
            </h2>
            <div className="space-y-1">
              {projects.map((p) => (
                <button
                  key={p.id}
                  onClick={() => router.push(`/projects/${p.id}`)}
                  className="w-full flex items-center justify-between px-4 py-3 rounded-lg bg-[var(--color-bg-surface)] border border-[var(--color-border)] hover:border-[var(--color-border-bright)] hover:bg-[var(--color-bg-hover)] transition-all group text-left"
                >
                  <span className="font-medium text-sm">{p.name}</span>
                  <span className="text-xs text-[var(--color-text-dim)] group-hover:text-[var(--color-text-muted)] transition-colors">
                    {p.keyframe_count} frames · {p.sticker_count} stickers
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
