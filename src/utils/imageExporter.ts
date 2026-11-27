import { toJpeg, toPng } from 'html-to-image';
import JSZip from 'jszip';

export type SocialDimensionKey = '1080x1080' | '1080x1920' | '1080x1350' | '1920x1080';

export const SOCIAL_DIMENSIONS: Record<SocialDimensionKey, { width: number; height: number; label: string }> = {
  '1080x1080': { width: 1080, height: 1080, label: 'Cuadrado 1080 × 1080 px' },
  '1080x1920': { width: 1080, height: 1920, label: 'Vertical Story 1080 × 1920 px' },
  '1080x1350': { width: 1080, height: 1350, label: 'Vertical Feed 1080 × 1350 px' },
  '1920x1080': { width: 1920, height: 1080, label: 'Horizontal 1920 × 1080 px' },
};

export async function renderElementToImageBlob(
  element: HTMLElement,
  format: 'png' | 'jpg',
  dimension: SocialDimensionKey
): Promise<Blob> {
  const { width, height } = SOCIAL_DIMENSIONS[dimension];
  const rect = element.getBoundingClientRect();
  const scaleX = width / Math.max(rect.width, 1);
  const scaleY = height / Math.max(rect.height, 1);
  const scale = Math.min(scaleX, scaleY);

  const dataUrl =
    format === 'png'
      ? await toPng(element, {
          canvasWidth: width,
          canvasHeight: height,
          pixelRatio: 1,
          backgroundColor: '#FFFFFF',
          style: {
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            width: `${width / scale}px`,
            height: `${height / scale}px`,
          },
        })
      : await toJpeg(element, {
          canvasWidth: width,
          canvasHeight: height,
          pixelRatio: 1,
          quality: 0.94,
          backgroundColor: '#FFFFFF',
          style: {
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            width: `${width / scale}px`,
            height: `${height / scale}px`,
          },
        });

  const res = await fetch(dataUrl);
  return await res.blob();
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function createZipFromEntries(
  entries: Array<{ filename: string; blob: Blob }>,
  zipFilename: string
): Promise<void> {
  const zip = new JSZip();
  for (const entry of entries) {
    zip.file(entry.filename, entry.blob);
  }
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(zipBlob, zipFilename);
}
