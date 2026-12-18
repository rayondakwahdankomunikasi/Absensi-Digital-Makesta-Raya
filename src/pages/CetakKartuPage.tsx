import { useMemo, useRef, useState } from 'react';
import { Printer } from 'lucide-react';
import { useMakesta } from '../context/MakestaContext';
import { IdCard } from '../components/IdCard';
import { ImageExportButton } from '../components/ImageExportButton';
import type { ParticipantKind } from '../lib/types';

export function CetakKartuPage() {
  const { participants, user, isCommittee } = useMakesta();
  const cardRefs = useRef<Map<string, HTMLDivElement>>(new Map());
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

  const printSheets = useMemo(() => {
    const sheets: typeof exportTargets[] = [];
    for (let i = 0; i < exportTargets.length; i += 8) {
      sheets.push(exportTargets.slice(i, i + 8));
    }
    return sheets;
  }, [exportTargets]);

  if (!user || !isCommittee) {
    return (
      <div className="mx-auto max-w-md rounded-xl border border-line bg-surface p-6 text-center">
        <h1 className="text-lg font-bold text-ink">Akses Terbatas</h1>
        <p className="mt-2 text-sm text-ink-muted">
          Silakan masuk sebagai Admin atau Panitia untuk mencetak kartu B2.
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
          <h1 className="text-2xl font-bold tracking-tight text-ink">
            Cetak Kartu (B2 · 60 × 90 mm)
          </h1>
          <p className="text-xs text-ink-muted tabular-nums">
            {selected.size > 0
              ? `${exportTargets.length} kartu dipilih`
              : `${list.length} kartu siap cetak`}
            {exportTargets.length > 0
              ? ` · A4 Landscape (${printSheets.length} halaman, maks. 8 kartu/halaman)`
              : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Kategori kartu"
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
              prefix="kartu"
              count={exportTargets.length}
              getItems={() =>
                exportTargets.flatMap((p) => {
                  const el = cardRefs.current.get(p.code);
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
            Cetak {exportTargets.length} Kartu
          </button>
        </div>
      </div>

      {list.length === 0 ? (
        <div className="rounded-xl border border-line bg-surface px-6 py-10 text-center">
          <p className="text-sm font-medium text-ink">Belum ada kartu untuk dicetak</p>
          <p className="mt-1 text-xs text-ink-muted">
            Tambahkan peserta atau panitia terlebih dahulu di menu Input Data.
          </p>
        </div>
      ) : (
        <>
          <div className="print:hidden flex flex-wrap justify-center gap-5 sm:justify-start">
            {list.map((p) => {
              const isChecked = selected.has(p.code);
              return (
                <div key={p.code} className="relative w-[60mm]">
                <input
                  type="checkbox"
                  checked={isChecked}
                  onChange={() => toggleSelect(p.code)}
                  aria-label={`Pilih kartu ${p.name}`}
                  className="no-print absolute right-2 top-2 z-20 h-4 w-4 accent-brand cursor-pointer"
                />
                <div
                  ref={(el) => {
                    if (el) cardRefs.current.set(p.code, el);
                    else cardRefs.current.delete(p.code);
                  }}
                >
                  <IdCard participant={p} />
                </div>

                <div className="no-print mt-2 flex justify-center gap-1.5">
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
            );
          })}
          </div>

          <div className="print-kartu-pages hidden print:block">
            {printSheets.map((sheet, sheetIdx) => (
              <div key={sheetIdx} className="print-kartu-sheet">
                {sheet.map((p) => (
                  <div key={p.code} className="print-kartu-slot">
                    <IdCard participant={p} />
                  </div>
                ))}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
