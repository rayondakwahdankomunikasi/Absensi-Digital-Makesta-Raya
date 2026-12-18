import { useRef, useState } from 'react';
import { ClipboardPaste, FileSpreadsheet, Loader2, Upload, X } from 'lucide-react';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import type { Gender, ParticipantKind } from '../lib/types';
import type { NewParticipantInput } from '../context/MakestaContext';
import { useToast } from './Toast';

interface ParsedRow {
  rowNum: number;
  data: NewParticipantInput;
  errors: string[];
}

interface BulkImportModalProps {
  defaultKind: ParticipantKind;
  onImport: (rows: NewParticipantInput[]) => Promise<number>;
}

const NAME_HEADERS = [
  'nama',
  'namalengkap',
  'namapeserta',
  'namapanitia',
  'namacalon',
  'name',
  'fullname',
];

const GENDER_HEADERS = [
  'lp',
  'jeniskelamin',
  'kelamin',
  'gender',
  'jk',
  'sex',
  'banom',
  'ipnuippnu',
  'organisasi',
];

const ORIGIN_HEADERS = [
  'asal',
  'asalpac',
  'asalranting',
  'asalpr',
  'asalkomisariat',
  'utusan',
  'delegasi',
  'pac',
  'ranting',
  'komisariat',
  'instansi',
  'alamat',
  'origin',
];

const KIND_HEADERS = ['kategori', 'jenis', 'kind', 'role', 'status'];

const POSITION_HEADERS = [
  'jabatan',
  'divisi',
  'position',
  'bidang',
  'sie',
  'seksi',
  'tugas',
];

const CODE_HEADERS = [
  'kode',
  'code',
  'kodepeserta',
  'kodepanitia',
  'idpeserta',
  'idpanitia',
  'id',
];

const SERIAL_HEADERS = ['no', 'nomor', 'nourut', 'num'];

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '');
}

function parseGender(raw: string): Gender | null {
  const v = raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
  if (
    [
      'L',
      'LK',
      'LAKI',
      'LAKILAKI',
      'PUTRA',
      'IPNU',
      'M',
      'MALE',
      'PRIA',
      'IKHWAN',
      'COWO',
      'COWOK',
    ].includes(v)
  ) {
    return 'L';
  }
  if (
    [
      'P',
      'PR',
      'PEREMPUAN',
      'PUTRI',
      'IPPNU',
      'F',
      'FEMALE',
      'WANITA',
      'AKHWAT',
      'CEWE',
      'CEWEK',
    ].includes(v)
  ) {
    return 'P';
  }
  if (v.includes('IPPNU')) return 'P';
  if (v.includes('IPNU')) return 'L';
  return null;
}

function parseKind(raw: string, fallback: ParticipantKind): ParticipantKind {
  const v = raw.trim().toLowerCase();
  if (v.includes('panitia') || v.includes('committee') || v.includes('pengurus')) return 'panitia';
  if (v.includes('peserta') || v.includes('participant')) return 'peserta';
  return fallback;
}

function isPermissionReadError(err: unknown): boolean {
  if (!err) return false;
  const name = err instanceof Error ? err.name : '';
  const msg = err instanceof Error ? err.message : String(err);
  return (
    name === 'NotReadableError' ||
    name === 'SecurityError' ||
    /could not be read|permission problems|notreadable|not readable/i.test(msg)
  );
}

async function readFileBytes(file: File): Promise<Uint8Array> {
  const attempts: Array<() => Promise<ArrayBuffer>> = [];

  if (typeof file.arrayBuffer === 'function') {
    attempts.push(() => file.arrayBuffer());
    attempts.push(() => file.slice(0, file.size, file.type).arrayBuffer());
  }

  attempts.push(
    () =>
      new Promise<ArrayBuffer>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (reader.result instanceof ArrayBuffer) resolve(reader.result);
          else reject(new Error('FileReader tidak menghasilkan ArrayBuffer'));
        };
        reader.onerror = () => reject(reader.error ?? new Error('Gagal membaca file'));
        reader.readAsArrayBuffer(file);
      })
  );

  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    attempts.push(async () => {
      const objectUrl = URL.createObjectURL(file);
      try {
        const res = await fetch(objectUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return await res.arrayBuffer();
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    });
  }

  let lastErr: unknown = null;
  for (const attempt of attempts) {
    try {
      const buf = await attempt();
      if (buf.byteLength > 0 || file.size === 0) {
        return new Uint8Array(buf);
      }
    } catch (err) {
      lastErr = err;
    }
  }

  if (isPermissionReadError(lastErr)) {
    throw new Error(
      `Browser tidak diizinkan membaca "${file.name}". Tutup file jika masih terbuka di Excel/WPS, atau simpan dulu ke folder lokal (Download/Desktop) jika berasal dari Google Drive/OneDrive/WhatsApp — atau gunakan tombol "Tempel dari Excel".`
    );
  }
  throw lastErr instanceof Error ? lastErr : new Error('Gagal membaca byte file.');
}

function isZipBytes(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}

function isOle2Bytes(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 8 &&
    bytes[0] === 0xd0 &&
    bytes[1] === 0xcf &&
    bytes[2] === 0x11 &&
    bytes[3] === 0xe0
  );
}

function containsAsciiOrUtf16Marker(bytes: Uint8Array, marker: string): boolean {
  const maxLen = Math.min(bytes.length, 65536);
  const ascii = Array.from(bytes.subarray(0, maxLen), (b) =>
    b >= 32 && b < 127 ? String.fromCharCode(b) : ''
  ).join('');
  return ascii.toLowerCase().includes(marker.toLowerCase());
}

function toBinaryString(bytes: Uint8Array): string {
  const chunk = 0x8000;
  let out = '';
  for (let i = 0; i < bytes.length; i += chunk) {
    out += String.fromCharCode(...bytes.subarray(i, Math.min(i + chunk, bytes.length)));
  }
  return out;
}

function localName(el: Element): string {
  return el.localName || el.nodeName.replace(/^.*:/, '');
}

function childElements(parent: Element | Document, name: string): Element[] {
  const res: Element[] = [];
  const children = parent.children;
  for (let i = 0; i < children.length; i++) {
    const child = children[i];
    if (localName(child) === name) res.push(child);
  }
  return res;
}

function findDescendants(root: Element | Document, name: string): Element[] {
  const res: Element[] = [];
  const all = root.getElementsByTagName('*');
  for (let i = 0; i < all.length; i++) {
    const el = all[i];
    if (localName(el) === name) res.push(el);
  }
  return res;
}

function extractTextFromRichNode(node: Element): string {
  const parts: string[] = [];
  const tNodes = findDescendants(node, 't');
  for (const t of tNodes) {
    // Skip phonetic hints (<rPh>)
    let cur: Element | null = t.parentElement;
    let inRph = false;
    while (cur && cur !== node) {
      if (localName(cur) === 'rPh') {
        inRph = true;
        break;
      }
      cur = cur.parentElement;
    }
    if (!inRph) parts.push(t.textContent ?? '');
  }
  return parts.join('');
}

function colRefToIndex(ref: string): number {
  const match = /^([A-Za-z]+)/.exec(ref);
  if (!match) return -1;
  const letters = match[1].toUpperCase();
  let col = 0;
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return col - 1;
}

function resolveZipTarget(basePath: string, target: string): string {
  if (target.startsWith('/')) return target.slice(1);
  const parts = basePath.split('/').slice(0, -1);
  for (const seg of target.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') parts.pop();
    else parts.push(seg);
  }
  return parts.join('/');
}

async function parseOoxmlWithJsZip(bytes: Uint8Array): Promise<XLSX.WorkBook> {
  const zip = await JSZip.loadAsync(bytes);
  const filesByLower = new Map<string, JSZip.JSZipObject>();
  zip.forEach((relativePath, entry) => {
    if (!entry.dir) {
      filesByLower.set(relativePath.replace(/^\/+/, '').toLowerCase(), entry);
    }
  });

  const getXml = async (path: string): Promise<Document | null> => {
    const entry = filesByLower.get(path.replace(/^\/+/, '').toLowerCase());
    if (!entry) return null;
    const text = await entry.async('text');
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (doc.getElementsByTagName('parsererror').length > 0) return null;
    return doc;
  };

  // 1. Parse shared strings (if present)
  const sharedStrings: string[] = [];
  const ssDoc = await getXml('xl/sharedStrings.xml');
  if (ssDoc) {
    for (const si of findDescendants(ssDoc, 'si')) {
      sharedStrings.push(extractTextFromRichNode(si));
    }
  }

  // 2. Map sheet names to worksheet XML paths via workbook.xml + rels
  const sheetEntries: Array<{ name: string; path: string }> = [];
  const wbDoc = await getXml('xl/workbook.xml');
  const relsDoc = await getXml('xl/_rels/workbook.xml.rels');

  const relMap = new Map<string, string>();
  if (relsDoc) {
    for (const rel of findDescendants(relsDoc, 'Relationship')) {
      const id = rel.getAttribute('Id') ?? '';
      const target = rel.getAttribute('Target') ?? '';
      if (id && target) {
        relMap.set(id, resolveZipTarget('xl/workbook.xml', target));
      }
    }
  }

  if (wbDoc) {
    for (const sheetEl of findDescendants(wbDoc, 'sheet')) {
      const name = sheetEl.getAttribute('name') || `Sheet${sheetEntries.length + 1}`;
      const rid =
        sheetEl.getAttribute('r:id') ||
        sheetEl.getAttributeNS(
          'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
          'id'
        ) ||
        sheetEl.getAttributeNS(
          'http://purl.oclc.org/ooxml/officeDocument/relationships',
          'id'
        ) ||
        '';
      const targetPath = rid ? relMap.get(rid) : undefined;
      if (targetPath && filesByLower.has(targetPath.toLowerCase())) {
        sheetEntries.push({ name, path: targetPath });
      }
    }
  }

  // Fallback: discover worksheets directly by filename
  if (sheetEntries.length === 0) {
    const discovered = Array.from(filesByLower.keys())
      .filter((k) => /^xl\/worksheets\/[^/]+\.xml$/i.test(k))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    discovered.forEach((path, idx) => {
      sheetEntries.push({ name: `Sheet${idx + 1}`, path });
    });
  }

  if (sheetEntries.length === 0) {
    throw new Error('Tidak ditemukan worksheet di dalam file .xlsx');
  }

  const outWb = XLSX.utils.book_new();
  const usedNames = new Set<string>();

  for (const entry of sheetEntries) {
    const sheetDoc = await getXml(entry.path);
    if (!sheetDoc) continue;

    const matrix: string[][] = [];
    let rowCursor = 0;

    for (const rowEl of findDescendants(sheetDoc, 'row')) {
      const rAttr = rowEl.getAttribute('r');
      const rowIdx = rAttr ? Math.max(0, parseInt(rAttr, 10) - 1) : rowCursor;
      rowCursor = rowIdx + 1;
      if (!matrix[rowIdx]) matrix[rowIdx] = [];

      let colCursor = 0;
      for (const cEl of childElements(rowEl, 'c')) {
        const ref = cEl.getAttribute('r') ?? '';
        const colIdx = ref ? colRefToIndex(ref) : colCursor;
        const safeCol = colIdx >= 0 ? colIdx : colCursor;
        colCursor = safeCol + 1;

        const cellType = cEl.getAttribute('t') ?? '';
        const vEl = childElements(cEl, 'v')[0];
        let val = '';

        if (cellType === 's') {
          const idx = vEl ? parseInt((vEl.textContent ?? '').trim(), 10) : NaN;
          val = Number.isFinite(idx) && idx >= 0 && idx < sharedStrings.length ? sharedStrings[idx] : '';
        } else if (cellType === 'inlineStr') {
          const isEl = childElements(cEl, 'is')[0];
          val = isEl ? extractTextFromRichNode(isEl) : extractTextFromRichNode(cEl);
        } else if (cellType === 'b') {
          val = (vEl?.textContent ?? '').trim() === '1' ? 'TRUE' : 'FALSE';
        } else if (cellType === 'e') {
          val = '';
        } else if (vEl) {
          val = (vEl.textContent ?? '').trim();
        }

        matrix[rowIdx][safeCol] = val;
      }
    }

    // Normalize sparse rows
    const cleanMatrix = matrix.map((row) => (row ? row.map((cell) => cell ?? '') : []));
    const ws = XLSX.utils.aoa_to_sheet(cleanMatrix);

    // Ensure unique Excel sheet name (<=31 chars)
    let safeName = entry.name.slice(0, 31) || 'Sheet';
    let suffix = 2;
    while (usedNames.has(safeName)) {
      const tag = `_${suffix++}`;
      safeName = entry.name.slice(0, 31 - tag.length) + tag;
    }
    usedNames.add(safeName);
    XLSX.utils.book_append_sheet(outWb, ws, safeName);
  }

  if (!outWb.SheetNames.length) {
    throw new Error('Isi worksheet tidak dapat diparse');
  }
  return outWb;
}

function tryReadDelimitedText(bytes: Uint8Array): XLSX.WorkBook | null {
  const candidates: string[] = [];
  if (bytes.length >= 2 && bytes[0] === 0xff && bytes[1] === 0xfe) {
    candidates.push(new TextDecoder('utf-16le').decode(bytes));
  } else {
    candidates.push(new TextDecoder('utf-8').decode(bytes));
  }

  for (const raw of candidates) {
    const text = raw.replace(/^\uFEFF/, '');
    if (!text.trim()) continue;
    try {
      const firstLine = text.split(/\r?\n/, 1)[0] ?? '';
      const semiCount = (firstLine.match(/;/g) ?? []).length;
      const commaCount = (firstLine.match(/,/g) ?? []).length;
      const tabCount = (firstLine.match(/\t/g) ?? []).length;

      const opts: XLSX.ParsingOptions = { type: 'string', raw: true };
      if (tabCount > commaCount && tabCount > semiCount) opts.FS = '\t';
      else if (semiCount > commaCount) opts.FS = ';';

      const wb = XLSX.read(text, opts);
      if (wb.SheetNames.length > 0) return wb;
    } catch {
      // try next strategy
    }
  }
  return null;
}

async function loadWorkbookFromFile(file: File): Promise<XLSX.WorkBook> {
  const bytes = await readFileBytes(file);
  if (bytes.byteLength === 0) {
    throw new Error('File kosong (0 byte). Pastikan file sudah tersimpan dengan benar.');
  }

  if (isOle2Bytes(bytes) && containsAsciiOrUtf16Marker(bytes, 'EncryptedPackage')) {
    throw new Error(
      'File Excel dilindungi password. Hapus password terlebih dahulu atau simpan ulang tanpa enkripsi.'
    );
  }

  const errors: string[] = [];
  const lowerName = file.name.toLowerCase();
  const zipFile = isZipBytes(bytes);

  // Strategy 1: Standard SheetJS read with Uint8Array
  try {
    const wb = XLSX.read(bytes, { type: 'array', cellDates: false });
    if (wb.SheetNames.length > 0) return wb;
    errors.push('SheetJS mengembalikan 0 sheet');
  } catch (err) {
    errors.push(err instanceof Error ? err.message : String(err));
  }

  // Strategy 2 & 3 for .xlsx / OOXML ZIP containers
  if (zipFile || lowerName.endsWith('.xlsx') || lowerName.endsWith('.xlsm')) {
    if (zipFile) {
      // Strategy 2: Re-pack ZIP cleanly with JSZip (fixes data descriptors, extra fields, ZIP flags)
      try {
        const zip = await JSZip.loadAsync(bytes);
        const repacked = await zip.generateAsync({
          type: 'uint8array',
          compression: 'STORE',
        });
        const wb = XLSX.read(repacked, { type: 'array', cellDates: false });
        if (wb.SheetNames.length > 0) return wb;
      } catch (err) {
        errors.push(`repack: ${err instanceof Error ? err.message : String(err)}`);
      }

      // Strategy 3: Direct OOXML XML parsing via JSZip + DOMParser
      try {
        return await parseOoxmlWithJsZip(bytes);
      } catch (err) {
        errors.push(`ooxml: ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  }

  // Strategy 4: Binary string fallback (helps legacy .xls BIFF files)
  if (isOle2Bytes(bytes) || lowerName.endsWith('.xls')) {
    try {
      const wb = XLSX.read(toBinaryString(bytes), { type: 'binary', cellDates: false });
      if (wb.SheetNames.length > 0) return wb;
    } catch (err) {
      errors.push(`binary: ${err instanceof Error ? err.message : String(err)}`);
    }
  }

  // Strategy 5: Text / CSV / TSV / HTML table fallback
  if (!zipFile && !isOle2Bytes(bytes)) {
    const textWb = tryReadDelimitedText(bytes);
    if (textWb) return textWb;
  }

  console.error('[BulkImport] Failed to read file:', file.name, errors);
  const detail = errors[0] || '';
  if (/password/i.test(detail)) {
    throw new Error('File Excel dilindungi password. Hapus password terlebih dahulu.');
  }
  throw new Error(
    `File "${file.name}" tidak dapat dibaca (${detail || 'format tidak dikenali'}). Coba simpan ulang sebagai .xlsx atau .csv.`
  );
}

function findHeaderValue(mapped: Record<string, string>, aliases: string[]): string {
  for (const key of aliases) {
    if (mapped[key] !== undefined && mapped[key] !== '') return mapped[key];
  }
  return '';
}

function detectHeaderRowIndex(matrix: string[][]): number {
  const limit = Math.min(matrix.length, 15);
  let bestIdx = 0;
  let bestScore = -1;

  for (let i = 0; i < limit; i++) {
    const row = matrix[i];
    if (!row) continue;
    const norms = row.map((cell) => normalizeHeader(cell)).filter(Boolean);
    if (norms.length === 0) continue;

    let score = 0;
    if (norms.some((n) => NAME_HEADERS.includes(n))) score += 5;
    if (norms.some((n) => GENDER_HEADERS.includes(n))) score += 3;
    if (norms.some((n) => ORIGIN_HEADERS.includes(n))) score += 2;
    if (norms.some((n) => KIND_HEADERS.includes(n))) score += 2;
    if (norms.some((n) => POSITION_HEADERS.includes(n))) score += 2;
    if (norms.some((n) => CODE_HEADERS.includes(n))) score += 1;

    if (score > bestScore) {
      bestScore = score;
      bestIdx = i;
    }
  }

  return bestScore > 0 ? bestIdx : matrix.findIndex((r) => r.some((c) => c.trim().length > 0));
}

function parseSheetRows(
  workbook: XLSX.WorkBook,
  sheetName: string,
  fallbackKind: ParticipantKind
): ParsedRow[] {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) return [];

  const rawMatrix = XLSX.utils
    .sheet_to_json<unknown[]>(sheet, {
      header: 1,
      defval: '',
      raw: false,
      blankrows: true,
    })
    .map((row) => (Array.isArray(row) ? row.map((cell) => String(cell ?? '').trim()) : []));

  const headerIdx = detectHeaderRowIndex(rawMatrix);
  if (headerIdx < 0) return [];

  const headerRow = rawMatrix[headerIdx] ?? [];
  const headers = headerRow.map((cell) => normalizeHeader(cell));
  const inferredKind = parseKind(sheetName, fallbackKind);

  const results: ParsedRow[] = [];
  for (let r = headerIdx + 1; r < rawMatrix.length; r++) {
    const row = rawMatrix[r];
    if (!row) continue;

    const mapped: Record<string, string> = {};
    let hasMeaningfulValue = false;

    for (let c = 0; c < Math.max(headers.length, row.length); c++) {
      const val = (row[c] ?? '').trim();
      const key = headers[c] ?? '';
      if (key) {
        mapped[key] = val;
      }
      if (val && !SERIAL_HEADERS.includes(key)) {
        hasMeaningfulValue = true;
      }
    }

    if (!hasMeaningfulValue) continue;

    const name = findHeaderValue(mapped, NAME_HEADERS);
    const genderRaw = findHeaderValue(mapped, GENDER_HEADERS);
    const origin = findHeaderValue(mapped, ORIGIN_HEADERS);
    const kindRaw = findHeaderValue(mapped, KIND_HEADERS);
    const position = findHeaderValue(mapped, POSITION_HEADERS);
    const customCode = findHeaderValue(mapped, CODE_HEADERS);

    // Ignore trailing empty/signature lines that only contain a number
    if (!name && !genderRaw && !origin && !position) continue;

    const errors: string[] = [];
    if (!name) errors.push('Nama kosong');
    const gender = parseGender(genderRaw);
    if (!gender) errors.push('L/P tidak valid');

    results.push({
      rowNum: r + 1,
      data: {
        name,
        gender: gender ?? 'L',
        origin,
        kind: kindRaw ? parseKind(kindRaw, inferredKind) : inferredKind,
        position,
        customCode: customCode || undefined,
      },
      errors,
    });
  }

  return results;
}

export function BulkImportModal({ defaultKind, onImport }: BulkImportModalProps) {
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [fileName, setFileName] = useState('');
  const [workbook, setWorkbook] = useState<XLSX.WorkBook | null>(null);
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [activeSheet, setActiveSheet] = useState('');
  const [rows, setRows] = useState<ParsedRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState('');

  function handleDownloadTemplate() {
    const sample = [
      {
        Nama: 'Ahmad Fauzi',
        'L/P': 'L',
        Asal: 'PAC Majalengka',
        Kategori: defaultKind,
        Jabatan: defaultKind === 'panitia' ? 'Divisi Acara' : '',
        Kode: '',
      },
      {
        Nama: 'Siti Aisyah',
        'L/P': 'P',
        Asal: 'PAC Kadipaten',
        Kategori: defaultKind,
        Jabatan: defaultKind === 'panitia' ? 'Sekretaris' : '',
        Kode: '',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template');
    XLSX.writeFile(wb, `template-makesta-${defaultKind}.xlsx`);
  }

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    // Start reading immediately before any state update so mobile/cloud handles stay valid
    const wbPromise = loadWorkbookFromFile(file);
    setFileName(file.name);

    try {
      const wb = await wbPromise;
      if (!wb.SheetNames.length) {
        toast.error('File tidak memiliki sheet yang terbaca.');
        return;
      }

      // Automatically select the first sheet containing valid rows
      let chosenSheet = wb.SheetNames[0];
      let parsed = parseSheetRows(wb, chosenSheet, defaultKind);
      if (!parsed.length && wb.SheetNames.length > 1) {
        for (const name of wb.SheetNames) {
          const candidate = parseSheetRows(wb, name, defaultKind);
          if (candidate.length > 0) {
            chosenSheet = name;
            parsed = candidate;
            break;
          }
        }
      }

      if (!parsed.length) {
        toast.error(
          'Tidak ditemukan baris data. Pastikan ada kolom Nama dan L/P (atau Jenis Kelamin / IPNU-IPPNU).'
        );
        return;
      }

      setWorkbook(wb);
      setSheetNames(wb.SheetNames);
      setActiveSheet(chosenSheet);
      setRows(parsed);
      setOpen(true);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : 'Gagal membaca file. Gunakan format .xlsx, .xls, atau .csv yang valid.'
      );
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  function handleParsePaste() {
    const cleaned = pasteText.replace(/^\uFEFF/, '').trim();
    if (!cleaned) {
      toast.error('Tempel dulu data tabel dari Excel atau Google Sheets.');
      return;
    }
    const bytes = new TextEncoder().encode(cleaned);
    const wb = tryReadDelimitedText(bytes);
    if (!wb || !wb.SheetNames.length) {
      toast.error('Teks yang ditempel tidak dapat diparse sebagai tabel.');
      return;
    }
    const firstSheet = wb.SheetNames[0];
    const parsed = parseSheetRows(wb, firstSheet, defaultKind);
    if (!parsed.length) {
      toast.error(
        'Tidak ditemukan baris data. Sertakan baris header seperti Nama dan L/P (atau Jenis Kelamin).'
      );
      return;
    }
    setFileName('Data Tempel (Excel/Sheets)');
    setWorkbook(wb);
    setSheetNames(wb.SheetNames);
    setActiveSheet(firstSheet);
    setRows(parsed);
    setPasteOpen(false);
    setPasteText('');
    setOpen(true);
  }

  function handleSheetChange(sheetName: string) {
    if (!workbook) return;
    setActiveSheet(sheetName);
    setRows(parseSheetRows(workbook, sheetName, defaultKind));
  }

  const invalidCount = rows.filter((r) => r.errors.length > 0).length;

  async function handleConfirmImport() {
    if (importing || invalidCount > 0 || rows.length === 0) return;
    setImporting(true);
    try {
      const saved = await onImport(rows.map((r) => r.data));
      toast.success(`${saved} data berhasil diimpor.`);
      setOpen(false);
      setRows([]);
      setFileName('');
      setWorkbook(null);
      setSheetNames([]);
      setActiveSheet('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Gagal mengimpor data.');
    } finally {
      setImporting(false);
    }
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileRef}
          type="file"
          accept=".xlsx,.xls,.csv,.tsv"
          onChange={handleFileChange}
          className="hidden"
        />
        <button
          type="button"
          onClick={handleDownloadTemplate}
          className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-ink hover:bg-surface-muted transition-colors whitespace-nowrap shrink-0"
        >
          <FileSpreadsheet className="h-3.5 w-3.5 text-brand" />
          Template .xlsx
        </button>
        <button
          type="button"
          onClick={() => fileRef.current?.click()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-ink hover:bg-surface-muted transition-colors whitespace-nowrap shrink-0"
        >
          <Upload className="h-3.5 w-3.5 text-brand" />
          Impor XLSX / CSV
        </button>
        <button
          type="button"
          onClick={() => setPasteOpen(true)}
          className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-surface px-3 py-2 text-xs font-medium text-ink hover:bg-surface-muted transition-colors whitespace-nowrap shrink-0"
        >
          <ClipboardPaste className="h-3.5 w-3.5 text-brand" />
          Tempel dari Excel
        </button>
      </div>

      {pasteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Tempel Data dari Excel"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="flex w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-line bg-surface">
            <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-ink">Tempel Data dari Excel / Sheets</h3>
                <p className="text-xs text-ink-muted">
                  Blok &amp; salin (Ctrl+C) tabel beserta baris header (Nama, L/P, Asal, dst.) lalu tempel di bawah.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPasteOpen(false)}
                aria-label="Tutup dialog tempel"
                className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="p-5">
              <textarea
                value={pasteText}
                onChange={(e) => setPasteText(e.target.value)}
                rows={8}
                placeholder={`Nama\tL/P\tAsal\tKategori\tJabatan\nAhmad Fauzi\tL\tPAC Majalengka\t${defaultKind}\t`}
                className="w-full rounded-lg border border-line bg-canvas p-3 font-mono text-xs text-ink focus:border-brand focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-line bg-canvas px-5 py-3.5">
              <button
                type="button"
                onClick={() => setPasteOpen(false)}
                className="rounded-lg border border-line bg-surface px-4 py-2 text-xs font-medium text-ink hover:bg-surface-muted transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleParsePaste}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-deep transition-colors"
              >
                Pratinjau Data
              </button>
            </div>
          </div>
        </div>
      )}

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Pratinjau Impor Data"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
        >
          <div className="flex max-h-[85vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-line bg-surface">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
              <div>
                <h3 className="text-base font-bold text-ink">Pratinjau Impor</h3>
                <p className="text-xs text-ink-muted">
                  {fileName} · {rows.length} baris
                  {invalidCount > 0 ? ` · ${invalidCount} baris perlu diperbaiki` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {sheetNames.length > 1 && (
                  <select
                    aria-label="Pilih sheet Excel"
                    value={activeSheet}
                    onChange={(e) => handleSheetChange(e.target.value)}
                    className="rounded-lg border border-line bg-canvas px-2.5 py-1.5 text-xs text-ink focus:border-brand focus:outline-none"
                  >
                    {sheetNames.map((name) => (
                      <option key={name} value={name}>
                        Sheet: {name}
                      </option>
                    ))}
                  </select>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Tutup dialog"
                  className="rounded-lg p-1.5 text-ink-muted hover:bg-surface-muted hover:text-ink"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-auto p-5">
              <div className="overflow-x-auto rounded-lg border border-line">
                <table className="w-full text-left text-xs">
                  <thead className="bg-surface-muted text-ink-muted">
                    <tr>
                      <th className="px-3 py-2 font-medium">Baris</th>
                      <th className="px-3 py-2 font-medium">Nama</th>
                      <th className="px-3 py-2 font-medium">L/P</th>
                      <th className="px-3 py-2 font-medium">Asal</th>
                      <th className="px-3 py-2 font-medium">Kategori</th>
                      <th className="px-3 py-2 font-medium">Jabatan</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => (
                      <tr
                        key={r.rowNum}
                        className={`border-t border-line ${
                          r.errors.length ? 'bg-red-50/60' : 'bg-white'
                        }`}
                      >
                        <td className="px-3 py-2 tabular-nums text-ink-muted">{r.rowNum}</td>
                        <td className="px-3 py-2 font-medium text-ink">{r.data.name || '—'}</td>
                        <td className="px-3 py-2 text-ink">{r.data.gender}</td>
                        <td className="px-3 py-2 text-ink-muted">{r.data.origin || '—'}</td>
                        <td className="px-3 py-2 capitalize text-ink">{r.data.kind}</td>
                        <td className="px-3 py-2 text-ink-muted">{r.data.position || '—'}</td>
                        <td
                          className={`px-3 py-2 font-medium ${
                            r.errors.length ? 'text-danger' : 'text-brand'
                          }`}
                        >
                          {r.errors.length ? r.errors.join('; ') : 'Valid'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {rows.length === 0 && (
                <p className="py-8 text-center text-xs text-ink-muted">
                  Sheet ini kosong. Pilih sheet lain atau periksa isi file Excel Anda.
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-line px-5 py-3.5 bg-canvas">
              <button
                type="button"
                disabled={importing}
                onClick={() => setOpen(false)}
                className="rounded-lg border border-line bg-surface px-4 py-2 text-xs font-medium text-ink hover:bg-surface-muted transition-colors"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={importing || invalidCount > 0 || rows.length === 0}
                onClick={() => void handleConfirmImport()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand px-4 py-2 text-xs font-semibold text-white hover:bg-brand-deep transition-colors disabled:opacity-50"
              >
                {importing && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {importing ? 'Menyimpan...' : `Impor ${rows.length} Data`}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
