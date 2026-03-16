"use client";

import { useRef, useEffect, useCallback, forwardRef, useImperativeHandle, useState } from "react";
import type { BrushMode } from "@/lib/types";

interface Props {
  imageUrl: string;
  width: number;
  height: number;
  brushMode: BrushMode;
  brushSize: number;
}

export interface BrushCanvasHandle {
  getCanvas: () => HTMLCanvasElement | null;
  clear: () => void;
}

const BrushCanvas = forwardRef<BrushCanvasHandle, Props>(
  ({ imageUrl, width, height, brushMode, brushSize }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const [drawing, setDrawing] = useState(false);
    const lastPos = useRef<{ x: number; y: number } | null>(null);

    useImperativeHandle(ref, () => ({
      getCanvas: () => canvasRef.current,
      clear: () => {
        const ctx = canvasRef.current?.getContext("2d");
        if (ctx) ctx.clearRect(0, 0, width, height);
      },
    }));

    const getColor = useCallback(() => {
      return brushMode === "inpaint"
        ? "rgba(239, 68, 68, 0.45)"
        : "rgba(59, 130, 246, 0.55)";
    }, [brushMode]);

    const getPos = useCallback(
      (e: React.MouseEvent) => {
        const rect = canvasRef.current?.getBoundingClientRect();
        if (!rect) return { x: 0, y: 0 };
        return {
          x: ((e.clientX - rect.left) / rect.width) * width,
          y: ((e.clientY - rect.top) / rect.height) * height,
        };
      },
      [width, height],
    );

    const draw = useCallback(
      (from: { x: number; y: number }, to: { x: number; y: number }) => {
        const ctx = canvasRef.current?.getContext("2d");
        if (!ctx) return;
        ctx.strokeStyle = getColor();
        ctx.lineWidth = brushSize;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.globalCompositeOperation = "source-over";
        ctx.beginPath();
        ctx.moveTo(from.x, from.y);
        ctx.lineTo(to.x, to.y);
        ctx.stroke();
      },
      [brushSize, getColor],
    );

    const handleMouseDown = useCallback(
      (e: React.MouseEvent) => {
        setDrawing(true);
        const pos = getPos(e);
        lastPos.current = pos;
        draw(pos, pos);
      },
      [getPos, draw],
    );

    const handleMouseMove = useCallback(
      (e: React.MouseEvent) => {
        if (!drawing || !lastPos.current) return;
        const pos = getPos(e);
        draw(lastPos.current, pos);
        lastPos.current = pos;
      },
      [drawing, getPos, draw],
    );

    const handleMouseUp = useCallback(() => {
      setDrawing(false);
      lastPos.current = null;
    }, []);

    useEffect(() => {
      const handleGlobalUp = () => {
        setDrawing(false);
        lastPos.current = null;
      };
      window.addEventListener("mouseup", handleGlobalUp);
      return () => window.removeEventListener("mouseup", handleGlobalUp);
    }, []);

    return (
      <div className="relative" style={{ width, height }}>
        <img
          src={imageUrl}
          alt="Keyframe"
          className="absolute inset-0 w-full h-full object-contain pointer-events-none"
          draggable={false}
        />
        <canvas
          ref={canvasRef}
          width={width}
          height={height}
          className="absolute inset-0 w-full h-full cursor-crosshair"
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
        />
      </div>
    );
  },
);

BrushCanvas.displayName = "BrushCanvas";
export default BrushCanvas;
