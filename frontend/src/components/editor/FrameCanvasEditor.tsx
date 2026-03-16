"use client";

import { useState, useRef, useCallback, useMemo, useEffect } from "react";
import dynamic from "next/dynamic";
import clsx from "clsx";
import { toast } from "sonner";

import type { Keyframe, Sticker, StickerInstance, EditMode, BrushMode } from "@/lib/types";
import { stickerEdit, brushEdit, promptEdit, undoKeyframe, revertKeyframe, propagateSticker } from "@/lib/api";
import { normalizeTransform } from "@/lib/transforms";
import { generateBinaryMask, canvasToBase64 } from "@/lib/maskUtils";

import BrushToolbar from "./BrushToolbar";
import BrushCanvas, { type BrushCanvasHandle } from "./BrushCanvas";
import Spinner from "@/components/ui/Spinner";

const KonvaStage = dynamic(() => import("./KonvaStage"), { ssr: false });

const CANVAS_W = 768;
const CANVAS_H = 432;

interface Props {
  keyframe: Keyframe | null;
  stickers: Sticker[];
  onKeyframeUpdated: (kf: Keyframe) => void;
}

export default function FrameCanvasEditor({ keyframe, stickers, onKeyframeUpdated }: Props) {
  const [editMode, setEditMode] = useState<EditMode>("select");
  const [brushMode, setBrushMode] = useState<BrushMode>("inpaint");
  const [brushSize, setBrushSize] = useState(16);
  const [brushPrompt, setBrushPrompt] = useState("");
  const [generating, setGenerating] = useState(false);
  const [lastRequestId, setLastRequestId] = useState<string | null>(null);

  const [instances, setInstances] = useState<StickerInstance[]>([]);
  const [selectedInstanceId, setSelectedInstanceId] = useState<string | null>(null);

  const [textPrompt, setTextPrompt] = useState("");
  const [viewport, setViewport] = useState<{ width: number; height: number }>({
    width: CANVAS_W,
    height: CANVAS_H,
  });

  const brushRef = useRef<BrushCanvasHandle>(null);
  const textPromptRef = useRef<HTMLInputElement>(null);

  const selectedInstance = useMemo(
    () => instances.find((i) => i.instanceId === selectedInstanceId) ?? null,
    [instances, selectedInstanceId],
  );

  useEffect(() => {
    if (!keyframe?.current_image_url) {
      setViewport({ width: CANVAS_W, height: CANVAS_H });
      return;
    }
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      const iw = img.naturalWidth || img.width;
      const ih = img.naturalHeight || img.height;
      if (!iw || !ih) {
        setViewport({ width: CANVAS_W, height: CANVAS_H });
        return;
      }
      const aspect = iw / ih;
      let width = CANVAS_W;
      let height = Math.round(width / aspect);
      if (height > CANVAS_H) {
        height = CANVAS_H;
        width = Math.round(height * aspect);
      }
      setViewport({ width, height });
    };
    img.onerror = () => setViewport({ width: CANVAS_W, height: CANVAS_H });
    img.src = keyframe.current_image_url;
  }, [keyframe?.current_image_url]);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if ((e.key === "Backspace" || e.key === "Delete") && selectedInstanceId) {
        e.preventDefault();
        setInstances((prev) => prev.filter((i) => i.instanceId !== selectedInstanceId));
        setSelectedInstanceId(null);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [selectedInstanceId]);

  const handleDropSticker = useCallback((sticker: Sticker, x: number, y: number) => {
    const id = `inst_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setInstances((prev) => [
      ...prev,
      {
        instanceId: id,
        sticker,
        x,
        y,
        scaleX: 0.5,
        scaleY: 0.5,
        rotation: 0,
      },
    ]);
    setSelectedInstanceId(id);
  }, []);

  const handleTransformEnd = useCallback(
    (id: string, attrs: { x: number; y: number; scaleX: number; scaleY: number; rotation: number }) => {
      setInstances((prev) =>
        prev.map((inst) =>
          inst.instanceId === id ? { ...inst, ...attrs } : inst,
        ),
      );
    },
    [],
  );

  const handleApplySticker = useCallback(async () => {
    if (!keyframe || !selectedInstance) return;
    setGenerating(true);

    const t = normalizeTransform(
      selectedInstance.x,
      selectedInstance.y,
      selectedInstance.scaleX,
      selectedInstance.scaleY,
      selectedInstance.rotation,
      viewport.width,
      viewport.height,
    );

    try {
      const res = await stickerEdit(
        keyframe.id,
        selectedInstance.sticker.id,
        t,
        "",
        viewport.width,
        viewport.height,
      );
      onKeyframeUpdated({ ...keyframe, current_image_url: res.image_url });
      setInstances((prev) => prev.filter((i) => i.instanceId !== selectedInstance.instanceId));
      setSelectedInstanceId(null);
      setLastRequestId(res.request_id ?? null);
      toast.success("Sticker applied");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      toast.error(`Sticker edit failed: ${msg}`);
    } finally {
      setGenerating(false);
    }
  }, [keyframe, selectedInstance, onKeyframeUpdated, viewport.width, viewport.height]);

  const handleApplyBrush = useCallback(async () => {
    if (!keyframe) return;
    const canvas = brushRef.current?.getCanvas();
    if (!canvas) return;

    const b64 =
      brushMode === "inpaint"
        ? generateBinaryMask(canvas)
        : canvasToBase64(canvas);

    setGenerating(true);
    try {
      const res = await brushEdit(keyframe.id, brushMode, brushPrompt, b64);
      onKeyframeUpdated({ ...keyframe, current_image_url: res.image_url });
      brushRef.current?.clear();
      setBrushPrompt("");
      setLastRequestId(res.request_id ?? null);
      toast.success(brushMode === "inpaint" ? "Inpainting complete" : "Concept applied");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      toast.error(`Brush edit failed: ${msg}`);
    } finally {
      setGenerating(false);
    }
  }, [keyframe, brushMode, brushPrompt, onKeyframeUpdated]);

  const handlePromptEdit = useCallback(async () => {
    if (!keyframe || !textPrompt.trim()) return;
    setGenerating(true);
    try {
      const res = await promptEdit(keyframe.id, textPrompt.trim());
      onKeyframeUpdated({ ...keyframe, current_image_url: res.image_url });
      setTextPrompt("");
      setLastRequestId(res.request_id ?? null);
      toast.success("Prompt edit applied");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      toast.error(`Prompt edit failed: ${msg}`);
    } finally {
      setGenerating(false);
    }
  }, [keyframe, textPrompt, onKeyframeUpdated]);

  const handleUndo = useCallback(async () => {
    if (!keyframe) return;
    try {
      const updated = await undoKeyframe(keyframe.id);
      onKeyframeUpdated(updated);
      toast.success("Undone");
    } catch {
      toast.error("Nothing to undo");
    }
  }, [keyframe, onKeyframeUpdated]);

  const handleRevert = useCallback(async () => {
    if (!keyframe) return;
    try {
      const updated = await revertKeyframe(keyframe.id);
      onKeyframeUpdated(updated);
      toast.success("Reverted to original");
    } catch {
      toast.error("Revert failed");
    }
  }, [keyframe, onKeyframeUpdated]);

  const handlePropagate = useCallback(async () => {
    if (!keyframe || !selectedInstance) return;
    setGenerating(true);
    const t = normalizeTransform(
      selectedInstance.x,
      selectedInstance.y,
      selectedInstance.scaleX,
      selectedInstance.scaleY,
      selectedInstance.rotation,
      viewport.width,
      viewport.height,
    );
    try {
      const results = await propagateSticker(
        keyframe.id,
        selectedInstance.sticker.id,
        t,
        "",
      );
      const count = Array.isArray(results) ? results.filter((r: { error?: string }) => !r.error).length : 0;
      toast.success(`Sticker propagated to ${count} frame(s)`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Unknown error";
      toast.error(`Propagation failed: ${msg}`);
    } finally {
      setGenerating(false);
    }
  }, [keyframe, selectedInstance, viewport.width, viewport.height]);

  if (!keyframe) {
    return (
      <div className="flex items-center justify-center h-full text-[var(--color-text-dim)] text-sm">
        Select a keyframe to start editing
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Top toolbar */}
      <div className="flex items-center justify-between px-4 py-2 border-b border-[var(--color-border)]">
        <div className="flex items-center gap-1">
          {(["select", "brush"] as const).map((m) => (
            <button
              key={m}
              onClick={() => setEditMode(m)}
              className={clsx(
                "px-3 py-1.5 rounded-md text-xs font-medium transition-colors capitalize",
                editMode === m
                  ? "bg-[var(--color-accent-muted)] text-[var(--color-accent)]"
                  : "text-[var(--color-text-dim)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg-hover)]",
              )}
            >
              {m === "select" ? "Select / Sticker" : "Brush"}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          {keyframe.history.length > 0 && (
            <button
              onClick={handleUndo}
              disabled={generating}
              className="px-3 py-1.5 rounded-md text-xs text-[var(--color-text-dim)] hover:text-[var(--color-text)] hover:bg-[var(--color-bg-hover)] disabled:opacity-40 transition-colors"
            >
              Undo
            </button>
          )}
          {keyframe.current_image_url !== keyframe.original_image_url && (
            <button
              onClick={handleRevert}
              disabled={generating}
              className="px-3 py-1.5 rounded-md text-xs text-[var(--color-danger)] hover:bg-[var(--color-danger-muted)] disabled:opacity-40 transition-colors"
            >
              Revert
            </button>
          )}
          {lastRequestId && (
            <span className="text-[10px] font-mono text-[var(--color-text-dim)] opacity-60">
              {lastRequestId.slice(0, 8)}
            </span>
          )}
        </div>
      </div>

      {/* Brush toolbar (only in brush mode) */}
      {editMode === "brush" && (
        <div className="px-4 py-2">
          <BrushToolbar
            brushMode={brushMode}
            onBrushModeChange={setBrushMode}
            brushSize={brushSize}
            onBrushSizeChange={setBrushSize}
            prompt={brushPrompt}
            onPromptChange={setBrushPrompt}
            onClear={() => brushRef.current?.clear()}
            onApply={handleApplyBrush}
            generating={generating}
          />
        </div>
      )}

      {/* Canvas area */}
      <div className="flex-1 flex items-center justify-center p-4 relative">
        <div
          className="relative rounded-lg overflow-hidden shadow-2xl"
          style={{ width: viewport.width, height: viewport.height }}
        >
          {editMode === "select" ? (
            <KonvaStage
              imageUrl={keyframe.current_image_url}
              width={viewport.width}
              height={viewport.height}
              instances={instances}
              selectedInstanceId={selectedInstanceId}
              onSelectInstance={setSelectedInstanceId}
              onTransformEnd={handleTransformEnd}
              onDropSticker={handleDropSticker}
            />
          ) : (
            <BrushCanvas
              ref={brushRef}
              imageUrl={keyframe.current_image_url}
              width={viewport.width}
              height={viewport.height}
              brushMode={brushMode}
              brushSize={brushSize}
            />
          )}

          {/* Generation overlay */}
          {generating && (
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm flex flex-col items-center justify-center gap-3 z-50">
              <Spinner size={32} />
              <span className="text-sm text-white/80 font-medium">
                Generating…
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Text prompt edit bar */}
      <div className="flex items-center gap-2 px-4 pb-2">
        <input
          ref={textPromptRef}
          type="text"
          value={textPrompt}
          onChange={(e) => setTextPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && textPrompt.trim()) handlePromptEdit();
          }}
          placeholder="Describe changes to this frame…"
          disabled={generating}
          className="flex-1 px-3 py-2 rounded-lg bg-[var(--color-bg-surface)] border border-[var(--color-border)] text-xs placeholder:text-[var(--color-text-dim)] focus:outline-none focus:border-[var(--color-accent)] disabled:opacity-40 transition-colors"
        />
        <button
          onClick={handlePromptEdit}
          disabled={generating || !textPrompt.trim()}
          className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--color-accent)] text-white text-xs font-medium hover:bg-[var(--color-accent-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          {generating && <Spinner size={12} />}
          Edit
        </button>
      </div>

      {/* Apply sticker button (select mode only) */}
      {editMode === "select" && selectedInstance && (
        <div className="flex justify-center gap-3 pb-3">
          <button
            onClick={handleApplySticker}
            disabled={generating}
            className="flex items-center gap-2 px-5 py-2 rounded-lg bg-[var(--color-accent)] text-white text-sm font-medium hover:bg-[var(--color-accent-hover)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            {generating && <Spinner size={14} />}
            Apply Sticker to AI
          </button>
          <button
            onClick={handlePropagate}
            disabled={generating}
            className="flex items-center gap-2 px-4 py-2 rounded-lg border border-[var(--color-border)] text-[var(--color-text-muted)] text-sm hover:border-[var(--color-accent)] hover:text-[var(--color-accent)] disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Propagate to All Frames
          </button>
        </div>
      )}
    </div>
  );
}
