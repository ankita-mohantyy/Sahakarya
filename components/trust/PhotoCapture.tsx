"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/Button";

type PhotoCaptureProps = {
  label?: string;
  onChange: (files: File[]) => void;
};

async function compressImage(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) return file;
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.78));
  bitmap.close();
  if (!blob) return file;
  return new File([blob], file.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
}

export function PhotoCapture({ label = "Capture photos", onChange }: PhotoCaptureProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);

  async function handleFiles(selected: FileList | null) {
    if (!selected) return;
    const compressed = await Promise.all(Array.from(selected).map(compressImage));
    setFiles(compressed);
    onChange(compressed);
  }

  return (
    <div className="space-y-2">
      <p className="text-sm font-semibold">{label}</p>
      <input
        accept="image/*"
        capture="environment"
        className="sr-only"
        multiple
        onChange={(event) => void handleFiles(event.currentTarget.files)}
        ref={inputRef}
        type="file"
      />
      <Button type="button" variant="secondary" onClick={() => inputRef.current?.click()}>
        Open camera or choose photos
      </Button>
      {files.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {files.map((file) => (
            <img
              alt="Selected condition photo"
              className="h-24 w-full rounded-2xl object-cover"
              key={`${file.name}-${file.size}`}
              src={URL.createObjectURL(file)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
