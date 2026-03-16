"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { toast } from "sonner";

import type { Project, Keyframe } from "@/lib/types";
import {
  getProject,
  uploadKeyframes,
  uploadSticker,
  updateStyleReference,
  updateSceneDescription,
} from "@/lib/api";

import FrameCanvasEditor from "@/components/editor/FrameCanvasEditor";
import SceneStyleBar from "@/components/editor/SceneStyleBar";
import KeyframeTimeline from "@/components/timeline/KeyframeTimeline";
import StickerPalette from "@/components/stickers/StickerPalette";
import Spinner from "@/components/ui/Spinner";

export default function ProjectPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [project, setProject] = useState<Project | null>(null);
  const [selectedKf, setSelectedKf] = useState<Keyframe | null>(null);
  const [loading, setLoading] = useState(true);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const p = await getProject(params.id);
      setProject(p);
      if (p.keyframes.length > 0 && !selectedKf) {
        setSelectedKf(p.keyframes[0]);
      }
    } catch {
      toast.error("Project not found");
      router.push("/");
    } finally {
      setLoading(false);
    }
  }, [params.id, router, selectedKf]);

  useEffect(() => {
    load();
  }, [load]);

  const handleUploadFrames = useCallback(
    async (e: React.ChangeEvent<HTMLInputElement>) => {
      const files = Array.from(e.target.files ?? []);
      if (!files.length || !project) return;
      try {
        const created = await uploadKeyframes(project.id, files);
        setProject((prev) => {
          if (!prev) return prev;
          return { ...prev, keyframes: [...prev.keyframes, ...created] };
        });
        if (!selectedKf && created.length > 0) {
          setSelectedKf(created[0]);
        }
        toast.success(`${created.length} frame(s) uploaded`);
      } catch (err: unknown) {
        const serverMessage =
          typeof err === "object" &&
          err !== null &&
          "response" in err &&
          typeof (err as { response?: unknown }).response === "object" &&
          (err as { response?: { data?: { error?: { message?: string } } } })
            .response?.data?.error?.message;
        toast.error(serverMessage || "Upload failed");
      }
      e.target.value = "";
    },
    [project, selectedKf],
  );

  const handleUploadSticker = useCallback(
    async (file: File, name: string) => {
      if (!project) return;
      try {
        const sticker = await uploadSticker(project.id, file, name);
        setProject((prev) => {
          if (!prev) return prev;
          return { ...prev, stickers: [...prev.stickers, sticker] };
        });
        toast.success(`Sticker "${name}" added`);
      } catch {
        toast.error("Sticker upload failed");
      }
    },
    [project],
  );

  const handleKeyframeUpdated = useCallback(
    (updated: Keyframe) => {
      setSelectedKf(updated);
      setProject((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          keyframes: prev.keyframes.map((kf) =>
            kf.id === updated.id ? updated : kf,
          ),
        };
      });
    },
    [],
  );

  const handleSetStyleReference = useCallback(
    async (url: string) => {
      if (!project) return;
      try {
        const updated = await updateStyleReference(project.id, url);
        setProject(updated);
        toast.success("Style reference set");
      } catch {
        toast.error("Failed to set style reference");
      }
    },
    [project],
  );

  const handleUploadStyleImage = useCallback(
    async (file: File) => {
      if (!project) return;
      try {
        const sticker = await uploadSticker(project.id, file, "__style_ref__");
        await handleSetStyleReference(sticker.reference_image_url);
      } catch {
        toast.error("Failed to upload style image");
      }
    },
    [project, handleSetStyleReference],
  );

  const handleDescriptionUpdate = useCallback(
    async (keyframeId: string, description: string) => {
      try {
        const updated = await updateSceneDescription(keyframeId, description);
        setProject((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            keyframes: prev.keyframes.map((kf) =>
              kf.id === updated.id ? updated : kf,
            ),
          };
        });
        if (selectedKf?.id === updated.id) {
          setSelectedKf(updated);
        }
      } catch {
        toast.error("Failed to update description");
      }
    },
    [selectedKf],
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen">
        <Spinner size={32} />
      </div>
    );
  }

  if (!project) return null;

  return (
    <div className="flex flex-col h-screen">
      {/* Header */}
      <header className="flex items-center justify-between px-4 py-2.5 border-b border-[var(--color-border)] bg-[var(--color-bg-elevated)]">
        <div className="flex items-center gap-3">
          <button
            onClick={() => router.push("/")}
            className="text-xs text-[var(--color-text-dim)] hover:text-[var(--color-text)] transition-colors"
          >
            &larr; Projects
          </button>
          <div className="h-4 w-px bg-[var(--color-border)]" />
          <h1
            className="text-sm font-semibold"
            style={{ fontFamily: "var(--font-display)" }}
          >
            {project.name}
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            multiple
            onChange={handleUploadFrames}
            className="hidden"
          />
          <button
            onClick={() => fileInputRef.current?.click()}
            className="px-3 py-1.5 rounded-md border border-[var(--color-border)] text-xs text-[var(--color-text-muted)] hover:border-[var(--color-border-bright)] hover:text-[var(--color-text)] transition-colors"
          >
            + Frames
          </button>
        </div>
      </header>

      {/* Scene style bar */}
      <SceneStyleBar
        project={project}
        selectedKeyframe={selectedKf}
        onSetStyleReference={handleSetStyleReference}
        onUploadStyleImage={handleUploadStyleImage}
      />

      {/* Main area */}
      <div className="flex flex-1 overflow-hidden">
        {/* Sticker palette */}
        <aside className="w-48 border-r border-[var(--color-border)] bg-[var(--color-bg-elevated)]">
          <StickerPalette
            stickers={project.stickers}
            onUpload={handleUploadSticker}
          />
        </aside>

        {/* Editor */}
        <main className="flex-1 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-hidden">
            <FrameCanvasEditor
              keyframe={selectedKf}
              stickers={project.stickers}
              onKeyframeUpdated={handleKeyframeUpdated}
            />
          </div>

          {/* Timeline with scene descriptions */}
          <div className="h-28 border-t border-[var(--color-border)] bg-[var(--color-bg-elevated)]">
            <KeyframeTimeline
              keyframes={project.keyframes}
              selectedId={selectedKf?.id ?? null}
              onSelect={setSelectedKf}
              onDescriptionUpdate={handleDescriptionUpdate}
            />
          </div>
        </main>
      </div>
    </div>
  );
}
