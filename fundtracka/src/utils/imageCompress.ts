export interface CompressedImageResult {
  mimeType: 'image/webp' | 'image/jpeg';
  base64: string;
  originalBytes: number;
  compressedBytes: number;
  savedPercent: number;
}

/**
 * Compresses and resizes images in the browser before upload so campaign photos
 * stay sharp while loading 5x-10x faster on mobile data networks.
 */
export async function compressImageForUpload(
  file: File,
  maxWidth = 1200,
  quality = 0.78
): Promise<CompressedImageResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Select a valid JPG, PNG, or WebP image.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image file.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Could not decode image file.'));
    el.src = dataUrl;
  });

  const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
  const targetW = Math.max(1, Math.round(img.naturalWidth * scale));
  const targetH = Math.max(1, Math.round(img.naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Image compression is not available in this browser.');
  }
  ctx.drawImage(img, 0, 0, targetW, targetH);

  // Prefer WebP when supported for ~30% smaller payloads; fallback to JPEG
  let outUrl = canvas.toDataURL('image/webp', quality);
  let mimeType: 'image/webp' | 'image/jpeg' = 'image/webp';
  if (!outUrl.startsWith('data:image/webp')) {
    outUrl = canvas.toDataURL('image/jpeg', quality);
    mimeType = 'image/jpeg';
  }

  const base64 = outUrl.includes(',') ? outUrl.split(',')[1] : outUrl;
  const compressedBytes = Math.round((base64.length * 3) / 4);
  const originalBytes = file.size || compressedBytes;
  const savedPercent =
    originalBytes > 0
      ? Math.max(0, Math.round(((originalBytes - compressedBytes) / originalBytes) * 100))
      : 0;

  return {
    mimeType,
    base64,
    originalBytes,
    compressedBytes,
    savedPercent,
  };
}
