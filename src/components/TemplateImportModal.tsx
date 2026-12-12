import {Download, FileSpreadsheet, Upload, X} from 'lucide-react';
import {ChangeEvent, useRef, useState} from 'react';
import {
  downloadCsvTemplate,
  downloadExcelTemplate,
  parseSpreadsheetFile,
  TEMPLATE_CONFIGS,
  TemplateEntityKind,
} from '../utils/excelTemplate';

export interface ImportSummaryResult {
  added: number;
  updated: number;
  skipped: number;
  message?: string;
  error?: string;
}

interface TemplateImportModalProps {
  open: boolean;
  kind: TemplateEntityKind;
  customRows?: (string | number)[][];
  customFileSuffix?: string;
  onClose: () => void;
  onImportRows: (
    rows: Record<string, string>[],
  ) => ImportSummaryResult | Promise<ImportSummaryResult>;
}

export function TemplateImportModal({
  open,
  kind,
  customRows,
  customFileSuffix,
  onClose,
  onImportRows,
}: TemplateImportModalProps) {
  const cfg = TEMPLATE_CONFIGS[kind];
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importing, setImporting] = useState(false);
  const [resultText, setResultText] = useState<string>('');
  const [errorText, setErrorText] = useState<string>('');

  if (!open) return null;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorText('');
    setResultText('');
    setImporting(true);
    try {
      const rows = await parseSpreadsheetFile(file);
      if (rows.length === 0) {
        setErrorText(
          'File kosong atau baris header kolom tidak terbaca. Pastikan menggunakan format template.',
        );
      } else {
        const res = await onImportRows(rows);
        if (res.error) {
          setErrorText(res.error);
        } else if (res.added === 0 && res.updated === 0 && res.skipped > 0) {
          setErrorText(
            res.message ||
              `Semua ${res.skipped} baris dilewati karena kolom wajib tidak sesuai atau tidak cocok dengan master data.`,
          );
        } else {
          setResultText(
            res.message ||
              `Berhasil memproses ${rows.length} baris (${res.added} ditambah, ${res.updated} diperbarui, ${res.skipped} dilewati).`,
          );
        }
      }
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Gagal membaca file Excel/CSV.');
    } finally {
      setImporting(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <FileSpreadsheet className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-slate-900">{cfg.title}</h3>
              <p className="text-xs text-slate-500">Unduh template lalu unggah kembali file .xlsx atau .csv</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Tutup modal template"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4">
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <p className="text-xs font-semibold text-slate-700">1. Unduh Format Template</p>
            <p className="mt-1 text-xs text-slate-600">
              Kolom template: <span className="font-medium text-slate-800">{cfg.headers.join(' · ')}</span>
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => downloadExcelTemplate(kind, customRows, customFileSuffix)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-emerald-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-emerald-800 whitespace-nowrap shrink-0"
              >
                <Download className="h-4 w-4" />
                Download Template Excel (.xlsx)
              </button>
              <button
                type="button"
                onClick={() => downloadCsvTemplate(kind, customRows, customFileSuffix)}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0"
              >
                <Download className="h-4 w-4" />
                Download CSV (.csv)
              </button>
            </div>
          </div>

          <div className="rounded-lg border border-slate-200 bg-white p-4">
            <p className="text-xs font-semibold text-slate-700">2. Petunjuk Pengisian</p>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-xs leading-relaxed text-slate-600">
              {cfg.instructions.map((ins, i) => (
                <li key={i}>{ins}</li>
              ))}
            </ul>
          </div>

          <div className="rounded-lg border border-dashed border-emerald-300 bg-emerald-50/40 p-5 text-center">
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv,.tsv"
              onChange={handleFileChange}
              className="hidden"
              id={`upload-template-${kind}`}
            />
            <label
              htmlFor={`upload-template-${kind}`}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-lg bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap"
            >
              <Upload className="h-4 w-4" />
              {importing ? 'Memproses & Menyimpan...' : 'Pilih File Excel / CSV untuk Diimpor'}
            </label>
            <p className="mt-2 text-xs text-slate-500">Mendukung format .xlsx, .xls, dan .csv</p>
          </div>

          {resultText ? (
            <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
              {resultText}
            </div>
          ) : null}

          {errorText ? (
            <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700">
              {errorText}
            </div>
          ) : null}
        </div>

        <div className="mt-5 flex justify-end border-t border-slate-100 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  );
}
