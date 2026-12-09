import {FileSpreadsheet, Plus, Search, Trash2, Upload} from 'lucide-react';
import {Jenjang} from '../types/madita';
import {getAvailableKelas} from '../utils/raportHelpers';

interface MasterCrudToolbarProps {
  searchQuery: string;
  onSearchChange: (val: string) => void;
  searchPlaceholder?: string;
  filterJenjang?: Jenjang | 'Semua';
  onFilterJenjangChange?: (val: Jenjang | 'Semua') => void;
  filterKelas?: number | 'Semua';
  onFilterKelasChange?: (val: number | 'Semua') => void;
  selectedCount?: number;
  onBulkDelete?: () => void;
  onOpenManualAdd?: () => void;
  manualAddLabel?: string;
  onOpenTemplateModal?: () => void;
}

export function MasterCrudToolbar({
  searchQuery,
  onSearchChange,
  searchPlaceholder = 'Cari nama atau data...',
  filterJenjang,
  onFilterJenjangChange,
  filterKelas,
  onFilterKelasChange,
  selectedCount = 0,
  onBulkDelete,
  onOpenManualAdd,
  manualAddLabel = 'Tambah Manual',
  onOpenTemplateModal,
}: MasterCrudToolbarProps) {
  const kelasOptions =
    filterJenjang === 'Wustho' ? getAvailableKelas('Wustho') : getAvailableKelas('Ula');

  return (
    <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-1 flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative flex-1 sm:min-w-[220px] sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="min-h-[42px] w-full rounded-lg border border-slate-200 bg-slate-50 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-emerald-600 focus:bg-white focus:outline-none"
            />
          </div>

          {onFilterJenjangChange && filterJenjang !== undefined ? (
            <select
              value={filterJenjang}
              onChange={(e) => {
                const next = e.target.value as Jenjang | 'Semua';
                onFilterJenjangChange(next);
                if (onFilterKelasChange) onFilterKelasChange('Semua');
              }}
              className="min-h-[42px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-700 focus:border-emerald-600 focus:bg-white focus:outline-none"
            >
              <option value="Semua">Semua Marhalah</option>
              <option value="Ula">MDT. Ula (1–6)</option>
              <option value="Wustho">MDT. Wustho (1–3)</option>
            </select>
          ) : null}

          {onFilterKelasChange && filterKelas !== undefined ? (
            <select
              value={filterKelas}
              onChange={(e) => {
                const v = e.target.value;
                onFilterKelasChange(v === 'Semua' ? 'Semua' : Number(v));
              }}
              className="min-h-[42px] rounded-lg border border-slate-200 bg-slate-50 px-3 text-sm font-medium text-slate-700 focus:border-emerald-600 focus:bg-white focus:outline-none"
            >
              <option value="Semua">Semua Kelas</option>
              {kelasOptions.map((k) => (
                <option key={k} value={k}>
                  Kelas {k}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {selectedCount > 0 && onBulkDelete ? (
            <button
              type="button"
              onClick={onBulkDelete}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2 text-sm font-medium text-red-700 transition-colors hover:bg-red-100 whitespace-nowrap shrink-0"
            >
              <Trash2 className="h-4 w-4" />
              Hapus Terpilih ({selectedCount})
            </button>
          ) : null}

          {onOpenTemplateModal ? (
            <button
              type="button"
              onClick={onOpenTemplateModal}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
              <Upload className="h-3.5 w-3.5 text-slate-500" />
              Template Excel / CSV
            </button>
          ) : null}

          {onOpenManualAdd ? (
            <button
              type="button"
              onClick={onOpenManualAdd}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-emerald-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-emerald-800 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              {manualAddLabel}
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
