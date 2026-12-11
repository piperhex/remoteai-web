import type { MapAssets, MapFile } from './model';
import { thumbnailSize } from './thumbnail';

export async function browserThumbnail(assets: MapAssets, file: MapFile, mime: string) {
  const bytes = await assets.read(file.hash);
  if (!bytes) return null;
  const source = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: mime }));
  try {
    const image = new Image();
    image.src = source;
    await image.decode();
    const canvas = document.createElement('canvas');
    Object.assign(canvas, thumbnailSize(image.naturalWidth, image.naturalHeight));
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/webp', .85);
  } finally {
    URL.revokeObjectURL(source);
  }
}
