import { useMemo, useRef, useState } from 'react';
import { Printer } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useMakesta } from '../context/MakestaContext';
import { ImageExportButton } from '../components/ImageExportButton';
import type { ParticipantKind } from '../lib/types';

export function CetakQrPage() {
  const { participants, user, isCommittee } = useMakesta();
  const tileRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const [filter, setFilter] = useState<'semua' | ParticipantKind>('semua');
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const list = useMemo(
    () => participants.filter((p) => filter === 'semua' || p.kind === filter),
    [participants, filter]
  );

  const exportTargets = useMemo(
    () => (selected.size > 0 ? list.filter((p) => selected.has(p.code)) : list),
    [list, selected]
  );

  if (!user || !isCommittee) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-line bg-surface p-6 text-center">
        <h1 className="text-lg font-bold text-ink">Akses Terbatas</h1>
        <p className="mt-2 text-sm text-ink-muted">
          Silakan masuk sebagai Admin atau Panitia untuk mencetak QR code.
        </p>
      </div>
    );
  }

  function toggleSelect(code: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  }

  return (
    <div className="space-y-6 print:space-y-0">
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-ink">Cetak QR Code</h1>
          <p className="text-xs text-ink-muted tabular-nums">
            {selected.size > 0
              ? `${exportTargets.length} QR dipilih`
              : `${list.length} QR siap cetak`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Kategori QR"
            value={filter}
            onChange={(e) => {
              setFilter(e.target.value as 'semua' | ParticipantKind);
              setSelected(new Set());
            }}
            className="rounded-lg border border-line bg-surface px-3 py-2 text-xs text-ink focus:border-brand focus:outline-none"
          >
            <option value="semua">Semua</option>
            <option value="peserta">Peserta</option>
            <option value="panitia">Panitia</option>
          </select>

          {(['png', 'jpg'] as const).map((fmt) => (
            <ImageExportButton
              key={fmt}
              format={fmt}
              prefix="qr"
              count={exportTargets.length}
              getItems={() =>
                exportTargets.flatMap((p) => {
                  const el = tileRefs.current.get(p.code);
                  return el ? [{ element: el, code: p.code, name: p.name }] : [];
                })
              }
            />
          ))}

          <button
            type="button"
            disabled={exportTargets.length === 0}
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-deep transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Printer className="h-3.5 w-3.5" />
            Cetak {exportTargets.length} QR
          </button>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface px-6 py-10 text-center">
          <p className="text-sm font-medium text-ink">Belum ada data untuk dicetak</p>
          <p className="mt-1 text-xs text-ink-muted">
            Tambahkan peserta atau panitia terlebih dahulu di menu Input Data.
          </p>
        </div>
      ) : (
        <div className="print-grid grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
          {list.map((p) => {
            const isChecked = selected.has(p.code);
            return (
              <div
                key={p.code}
                className={`relative min-w-0 ${
                  selected.size > 0 && !isChecked ? 'print:hidden' : ''
                }`}
              >
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() => toggleSelect(p.code)}
                  aria-label={`Pilih QR ${p.name}`}
                  className="no-print absolute right-2.5 top-2.5 z-10 h-4 w-4 accent-brand cursor-pointer"
                />
                <div
                  ref={(el) => {
                    if (el) tileRefs.current.set(p.code, el);
                    else tileRefs.current.delete(p.code);
                  }}
                  className={`qr-tile-print flex flex-col items-center rounded-xl border bg-white p-4 text-center ${
                    isChecked ? 'border-brand' : 'border-line'
                  }`}
                >
                  <QRCodeSVG
                    value={p.code}
                    size={120}
                    includeMargin
                    fgColor="#122922"
                    bgColor="#ffffff"
                    level="M"
                  />
                  <p className="mt-2 line-clamp-2 text-xs font-semibold text-ink">{p.name}</p>
                  <p className="mt-0.5 font-mono text-[10px] font-semibold text-brand tabular-nums">
                    {p.code}
                  </p>
                  <p className="mt-0.5 text-[10px] capitalize text-ink-muted">{p.kind}</p>
                </div>

                <div className="no-print mt-2 flex justify-center gap-1.5">
                  {(['png', 'jpg'] as const).map((fmt) => (
                    <ImageExportButton
                      key={fmt}
                      format={fmt}
                      prefix="qr"
                      count={1}
                      compact
                      getItems={() => {
                        const el = tileRefs.current.get(p.code);
                        return el ? [{ element: el, code: p.code, name: p.name }] : [];
                      }}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
