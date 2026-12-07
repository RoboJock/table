"use client";

import { useEffect, useRef, useState } from "react";
import { PHOTO_OUT, PHOTO_VIEW, imageFrame, photoOk } from "../lib/profile";

export function Avatar({ photo, className }: { photo: string; className?: string }) {
  if (!photo) return null;
  return <img className={className ? `avatar ${className}` : "avatar"} src={photo} alt="" />;
}

export function PhotoCrop({
  file,
  onCancel,
  onSave,
}: {
  file: File;
  onCancel: () => void;
  onSave: (dataUrl: string) => void;
}) {
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [message, setMessage] = useState("");
  const drag = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const next = new Image();
    next.onload = () => setImage(next);
    next.onerror = () => setMessage("That picture couldn't be opened.");
    next.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const frame = image ? imageFrame(image.naturalWidth, image.naturalHeight, zoom, pan.x, pan.y) : null;

  function usePhoto() {
    if (!image || !frame) return;
    const canvas = document.createElement("canvas");
    canvas.width = PHOTO_OUT;
    canvas.height = PHOTO_OUT;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(image, frame.sx, frame.sy, frame.sw, frame.sh, 0, 0, PHOTO_OUT, PHOTO_OUT);
    let quality = 0.86;
    let dataUrl = canvas.toDataURL("image/jpeg", quality);
    while (!photoOk(dataUrl) && quality > 0.5) {
      quality -= 0.08;
      dataUrl = canvas.toDataURL("image/jpeg", quality);
    }
    if (!photoOk(dataUrl)) {
      setMessage("That picture is still too big. Try a tighter crop.");
      return;
    }
    onSave(dataUrl);
  }

  return (
    <div className="stack crop">
      <p className="muted">Drag the picture, then zoom until it looks right.</p>
      <div
        className="crop-frame"
        onPointerDown={(event) => {
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
        }}
        onPointerMove={(event) => {
          if (!drag.current) return;
          setPan({
            x: drag.current.panX + (event.clientX - drag.current.x),
            y: drag.current.panY + (event.clientY - drag.current.y),
          });
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
      >
        {image && frame ? (
          <img
            src={image.src}
            alt=""
            draggable={false}
            style={{ width: frame.width, height: frame.height, left: frame.left, top: frame.top }}
          />
        ) : null}
      </div>
      <label>
        Zoom
        <input
          type="range"
          min={1}
          max={3}
          step={0.01}
          value={zoom}
          onChange={(event) => setZoom(Number(event.target.value))}
        />
      </label>
      {message ? <p className="status">{message}</p> : null}
      <div className="row">
        <button type="button" disabled={!image} onClick={usePhoto}>
          Use this picture
        </button>
        <button type="button" className="secondary" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </div>
  );
}

export const CROP_VIEW = PHOTO_VIEW;
