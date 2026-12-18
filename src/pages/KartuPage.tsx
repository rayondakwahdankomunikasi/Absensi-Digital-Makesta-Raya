import { useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { useMakesta } from '../context/MakestaContext';
import { IdCard } from '../components/IdCard';
import { ImageExportButton } from '../components/ImageExportButton';

export function KartuPage() {
  const { participants, loading } = useMakesta();
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const [query, setQuery] = useState('');

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return participants
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.code.toLowerCase().includes(q) ||
          p.origin.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [participants, query]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-ink">Kartu Peserta Digital</h1>
        <p className="mt-1 text-sm text-ink-muted">
          Cari nama lengkap, asal PAC/Ranting, atau kode kartu untuk menampilkan dan mengunduh kartu
          digital ukuran B2 (60 × 90 mm).
        </p>
      </div>

      <div className="relative max-w-md">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ketik minimal 2 huruf nama atau kode..."
          aria-label="Cari kartu peserta"
          className="w-full rounded-lg border border-line bg-surface py-2.5 pl-9 pr-3 text-sm text-ink placeholder:text-ink-muted/70 focus:border-brand focus:outline-none"
        />
      </div>

      {loading && (
        <p className="text-sm text-ink-muted">Memuat daftar kartu...</p>
      )}

      {!loading && query.trim().length < 2 && (
        <div className="rounded-xl border border-line bg-surface px-6 py-10 text-center">
          <p className="text-sm font-medium text-ink">Mulai pencarian kartu Anda</p>
          <p className="mt-1 text-xs text-ink-muted">
            Masukkan minimal 2 karakter dari nama atau kode (misalnya <span className="font-mono">MKS-</span>)
            untuk menampilkan kartu digital.
          </p>
        </div>
      )}

      {!loading && query.trim().length >= 2 && matches.length === 0 && (
        <div className="rounded-xl border border-line bg-surface px-6 py-10 text-center">
          <p className="text-sm font-medium text-ink">Kartu tidak ditemukan</p>
          <p className="mt-1 text-xs text-ink-muted">
            Pastikan ejaan nama atau kode sudah sesuai dengan data pendaftaran panitia.
          </p>
        </div>
      )}

      {matches.length > 0 && (
        <div className="flex flex-wrap justify-center gap-6 sm:justify-start">
          {matches.map((p) => (
            <div key={p.code} className="w-[60mm] space-y-2.5">
              <div
                ref={(el) => {
                  if (el) cardRefs.current.set(p.code, el);
                  else cardRefs.current.delete(p.code);
                }}
              >
                <IdCard participant={p} />
              </div>
              <div className="no-print flex items-center justify-center gap-2">
                {(['png', 'jpg'] as const).map((fmt) => (
                  <ImageExportButton
                    key={fmt}
                    format={fmt}
                    prefix="kartu"
                    count={1}
                    compact
                    getItems={() => {
                      const el = cardRefs.current.get(p.code);
                      return el ? [{ element: el, code: p.code, name: p.name }] : [];
                    }}
                  />
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
