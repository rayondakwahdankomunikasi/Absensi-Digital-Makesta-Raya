export interface ExportItem {
  element: HTMLElement;
  code: string;
  name: string;
}

export function buildExportFilename(
  prefix: string,
  code: string,
  name: string,
  format: 'png' | 'jpg'
): string {
  const safe = `${prefix}-${code}-${name}`
    .normalize('NFKD')
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/-+/g, '-')
    .slice(0, 140);
  return `${safe}.${format}`;
}

export async function renderAndDownloadImages(
  items: ExportItem[],
  format: 'png' | 'jpg',
  prefix: string,
  onProgress?: (done: number, total: number) => void
): Promise<void> {
  if (!items.length) {
    throw new Error('Pilih minimal satu item untuk diunduh.');
  }

  const [{ default: html2canvas }] = await Promise.all([
    import('html2canvas-pro'),
    document.fonts?.ready ?? Promise.resolve(),
  ]);

  const files: { name: string; blob: Blob }[] = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const imgs = Array.from(item.element.querySelectorAll('img'));
    await Promise.all(
      imgs.map(async (img) => {
        if (!img.complete) {
          await new Promise<void>((resolve) => {
            img.onload = () => resolve();
            img.onerror = () => resolve();
          });
        }
        try {
          await img.decode();
        } catch {
          // ignore decode error on fallback images
        }
      })
    );

    const canvas = await html2canvas(item.element, {
      scale: 3,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
    });

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('Gagal membuat file gambar.'))),
        format === 'jpg' ? 'image/jpeg' : 'image/png',
        0.95
      );
    });

    files.push({
      name: buildExportFilename(prefix, item.code, item.name, format),
      blob,
    });
    onProgress?.(i + 1, items.length);
  }

  if (files.length === 1) {
    triggerBlobDownload(files[0].blob, files[0].name);
    return;
  }

  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  files.forEach((file, idx) => {
    zip.file(`${String(idx + 1).padStart(3, '0')}-${file.name}`, file.blob);
  });
  const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
  triggerBlobDownload(zipBlob, `makesta-${prefix}-${format}-${files.length}.zip`);
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
