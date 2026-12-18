import { useState } from 'react';
import { Download, Loader2 } from 'lucide-react';
import { renderAndDownloadImages, type ExportItem } from '../lib/export';
import { useToast } from './Toast';

interface ImageExportButtonProps {
  format: 'png' | 'jpg';
  prefix: string;
  count: number;
  getItems: () => ExportItem[];
  compact?: boolean;
}

export function ImageExportButton({
  format,
  prefix,
  count,
  getItems,
  compact = false,
}: ImageExportButtonProps) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);

  async function handleExport() {
    if (busy || count === 0) return;
    setBusy(true);
    setProgress(0);
    try {
      const items = getItems();
      if (!items.length) {
        throw new Error('Tidak ada elemen yang siap diunduh.');
      }
      await renderAndDownloadImages(items, format, prefix, (done) => {
        setProgress(done);
      });
      toast.success(
        items.length > 1
          ? `${items.length} file ${format.toUpperCase()} berhasil diunduh (ZIP).`
          : `File ${format.toUpperCase()} berhasil diunduh.`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal menyiapkan unduhan.');
    } finally {
      setBusy(false);
    }
  }

  const label = busy
    ? `Menyiapkan ${progress}/${count}`
    : count > 1
      ? `Unduh ${count} ${format.toUpperCase()}`
      : format.toUpperCase();

  return (
    <button
      type="button"
      onClick={() => void handleExport()}
      disabled={busy || count === 0}
      title={label}
      aria-label={label}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg border border-line bg-surface font-medium text-ink transition-colors hover:bg-surface-muted disabled:opacity-50 whitespace-nowrap shrink-0 ${
        compact ? 'h-8 px-2.5 text-xs' : 'px-3 py-2 text-xs'
      }`}
    >
      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
      {!compact || busy ? label : format.toUpperCase()}
    </button>
  );
}
