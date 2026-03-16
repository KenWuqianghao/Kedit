"use client";

import { useRef, useEffect, useCallback } from "react";
import { Stage, Layer, Image as KonvaImage, Transformer } from "react-konva";
import useImage from "use-image";
import type { StickerInstance, Sticker } from "@/lib/types";
import type Konva from "konva";

interface Props {
  imageUrl: string;
  width: number;
  height: number;
  instances: StickerInstance[];
  selectedInstanceId: string | null;
  onSelectInstance: (id: string | null) => void;
  onTransformEnd: (id: string, attrs: { x: number; y: number; scaleX: number; scaleY: number; rotation: number }) => void;
  onDropSticker: (sticker: Sticker, x: number, y: number) => void;
}

function BackgroundImage({ url, width, height }: { url: string; width: number; height: number }) {
  const [image] = useImage(url, "anonymous");
  return <KonvaImage image={image} width={width} height={height} listening={false} />;
}

function StickerNode({
  inst,
  isSelected,
  onSelect,
  onTransformEnd,
}: {
  inst: StickerInstance;
  isSelected: boolean;
  onSelect: () => void;
  onTransformEnd: (attrs: { x: number; y: number; scaleX: number; scaleY: number; rotation: number }) => void;
}) {
  const [image] = useImage(inst.sticker.reference_image_url, "anonymous");
  const shapeRef = useRef<Konva.Image>(null);
  const trRef = useRef<Konva.Transformer>(null);

  useEffect(() => {
    if (isSelected && trRef.current && shapeRef.current) {
      trRef.current.nodes([shapeRef.current]);
      trRef.current.getLayer()?.batchDraw();
    }
  }, [isSelected]);

  const handleTransformEnd = useCallback(() => {
    const node = shapeRef.current;
    if (!node) return;
    onTransformEnd({
      x: node.x(),
      y: node.y(),
      scaleX: node.scaleX(),
      scaleY: node.scaleY(),
      rotation: node.rotation(),
    });
  }, [onTransformEnd]);

  return (
    <>
      <KonvaImage
        ref={shapeRef}
        image={image}
        x={inst.x}
        y={inst.y}
        scaleX={inst.scaleX}
        scaleY={inst.scaleY}
        rotation={inst.rotation}
        draggable
        onClick={onSelect}
        onTap={onSelect}
        onDragEnd={handleTransformEnd}
        onTransformEnd={handleTransformEnd}
        offsetX={image ? image.width / 2 : 0}
        offsetY={image ? image.height / 2 : 0}
      />
      {isSelected && (
        <Transformer
          ref={trRef}
          rotateEnabled
          enabledAnchors={[
            "top-left",
            "top-right",
            "bottom-left",
            "bottom-right",
          ]}
          borderStroke="var(--color-accent)"
          anchorStroke="var(--color-accent)"
          anchorFill="#fff"
          anchorSize={8}
          boundBoxFunc={(oldBox, newBox) => {
            if (Math.abs(newBox.width) < 10 || Math.abs(newBox.height) < 10) {
              return oldBox;
            }
            return newBox;
          }}
        />
      )}
    </>
  );
}

export default function KonvaStage({
  imageUrl,
  width,
  height,
  instances,
  selectedInstanceId,
  onSelectInstance,
  onTransformEnd,
  onDropSticker,
}: Props) {
  const containerRef = useRef<HTMLDivElement>(null);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      const raw = e.dataTransfer.getData("application/kedit-sticker");
      if (!raw) return;
      const sticker: Sticker = JSON.parse(raw);
      const rect = e.currentTarget.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      onDropSticker(sticker, x, y);
    },
    [onDropSticker],
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "copy";
  }, []);

  return (
    <div
      ref={containerRef}
      onDrop={handleDrop}
      onDragOver={handleDragOver}
      style={{ width, height }}
      className="relative"
    >
      <Stage
        width={width}
        height={height}
        onMouseDown={(e) => {
          if (e.target === e.target.getStage()) {
            onSelectInstance(null);
          }
        }}
      >
        <Layer>
          <BackgroundImage url={imageUrl} width={width} height={height} />
        </Layer>
        <Layer>
          {instances.map((inst) => (
            <StickerNode
              key={inst.instanceId}
              inst={inst}
              isSelected={inst.instanceId === selectedInstanceId}
              onSelect={() => onSelectInstance(inst.instanceId)}
              onTransformEnd={(attrs) => onTransformEnd(inst.instanceId, attrs)}
            />
          ))}
        </Layer>
      </Stage>
    </div>
  );
}
