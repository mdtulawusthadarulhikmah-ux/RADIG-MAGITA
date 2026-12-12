import {Pencil, Trash2, X} from 'lucide-react';
import {FormEvent, useMemo, useState} from 'react';
import {AppData, Jenjang, Subject} from '../../types/madita';
import {
  normalizeCompareText,
  normalizeJenjang,
  parseKelasNumber,
  parseNumberSafe,
  pickField,
} from '../../utils/excelTemplate';
import {createId, getAvailableKelas} from '../../utils/raportHelpers';
import {ConfirmModal} from '../ConfirmModal';
import {MasterCrudToolbar} from '../MasterCrudToolbar';
import {ImportSummaryResult, TemplateImportModal} from '../TemplateImportModal';

interface MapelViewProps {
  data: AppData;
  onUpdateData: (
    updater: (prev: AppData) => AppData,
    options?: {rethrow?: boolean},
  ) => Promise<void> | void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

const EMPTY_FORM = {
  id: '',
  nama: '',
  kelompok: 'Syariah',
  jenjang: 'Ula' as Jenjang,
  kelas: 1,
  kkm: 75,
};

const KELOMPOK_OPTIONS = [
  'Al-Quran',
  'Hadits',
  'Akidah',
  'Syariah',
  'Akhlak',
  'Alat',
  'Bahasa',
  'Sejarah',
  'Umum',
];

const CUSTOM_KELOMPOK_VALUE = '__custom__';

export function MapelView({data, onUpdateData, onNotify}: MapelViewProps) {
  const [search, setSearch] = useState('');
  const [filterJenjang, setFilterJenjang] = useState<Jenjang | 'Semua'>('Semua');
  const [filterKelas, setFilterKelas] = useState<number | 'Semua'>('Semua');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ids: string[]; label: string} | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [isCustomKelompok, setIsCustomKelompok] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.subjects.filter((m) => {
      if (filterJenjang !== 'Semua' && m.jenjang !== filterJenjang) return false;
      if (filterKelas !== 'Semua' && m.kelas !== filterKelas) return false;
      if (!q) return true;
      return m.nama.toLowerCase().includes(q) || m.kelompok.toLowerCase().includes(q);
    });
  }, [data.subjects, search, filterJenjang, filterKelas]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.nama.trim()) {
      onNotify('error', 'Nama Mapel wajib diisi');
      return;
    }

    try {
      await onUpdateData(
        (prev) => {
          const payload: Subject = {
            id: form.id || createId('mp'),
            nama: form.nama.trim(),
            kelompok: form.kelompok.trim() || 'Umum',
            jenjang: form.jenjang,
            kelas: form.kelas,
            kkm: Math.min(100, Math.max(0, Number(form.kkm) || 75)),
          };
          const exists = prev.subjects.some((m) => m.id === payload.id);
          return {
            ...prev,
            subjects: exists
              ? prev.subjects.map((m) => (m.id === payload.id ? payload : m))
              : [...prev.subjects, payload],
          };
        },
        {rethrow: true},
      );

      onNotify('success', form.id ? 'Mata pelajaran diperbarui' : 'Mata pelajaran ditambahkan', form.nama);
      setFormOpen(false);
    } catch {
      // Notifikasi error ditangani oleh handler sinkronisasi Firebase
    }
  };

  const handleDeleteConfirmed = async () => {
    if (!confirmDelete) return;
    const count = confirmDelete.ids.length;
    const targetSet = new Set(confirmDelete.ids);
    try {
      await onUpdateData(
        (prev) => ({
          ...prev,
          subjects: prev.subjects.filter((m) => !targetSet.has(m.id)),
          assignments: prev.assignments.filter((a) => !targetSet.has(a.mapelId)),
          scores: prev.scores.filter((sc) => !targetSet.has(sc.mapelId)),
        }),
        {rethrow: true},
      );
      setSelectedIds((prev) => prev.filter((id) => !targetSet.has(id)));
      onNotify('success', 'Mata pelajaran dihapus', `${count} mapel dihapus.`);
      setConfirmDelete(null);
    } catch {
      // Pertahankan modal konfirmasi bila gagal menyimpan ke server
    }
  };

  const handleImportRows = async (rows: Record<string, string>[]): Promise<ImportSummaryResult> => {
    let added = 0;
    let updated = 0;
    let skipped = 0;

    try {
      await onUpdateData((prev) => {
        const list = [...prev.subjects];
        for (const row of rows) {
          const nama = pickField(
            row,
            ['nama mata pelajaran', 'nama_mapel', 'nama mapel', 'mata pelajaran', 'mapel', 'kitab'],
            ['guru', 'pengajar'],
          ).trim();
          if (!nama) {
            skipped++;
            continue;
          }
          const jenjang = normalizeJenjang(pickField(row, ['marhalah', 'jenjang', 'tingkat']));
          const kelas = parseKelasNumber(pickField(row, ['kelas', 'kls']), jenjang);
          const kelompok =
            pickField(row, ['kelompok', 'kategori', 'rumpun']).trim() || 'Umum';
          const kkm = Math.min(
            100,
            Math.max(0, Math.round(parseNumberSafe(pickField(row, ['kkm', 'kbm', 'nilai minimal']), 75))),
          );

          const normNama = normalizeCompareText(nama);
          const idx = list.findIndex(
            (m) =>
              normalizeCompareText(m.nama) === normNama &&
              m.jenjang === jenjang &&
              m.kelas === kelas,
          );
          if (idx >= 0) {
            list[idx] = {...list[idx], nama, kelompok, kkm};
            updated++;
          } else {
            list.push({id: createId('mp'), nama, kelompok, jenjang, kelas, kkm});
            added++;
          }
        }
        return {...prev, subjects: list};
      }, {rethrow: true});

      onNotify('success', 'Impor Mapel Selesai', `${added} ditambah, ${updated} diperbarui.`);
      return {added, updated, skipped};
    } catch (err) {
      return {
        added: 0,
        updated: 0,
        skipped: rows.length,
        error: err instanceof Error ? err.message : 'Gagal menyimpan mata pelajaran ke database.',
      };
    }
  };

  const allSelected = filtered.length > 0 && filtered.every((m) => selectedIds.includes(m.id));

  return (
    <div className="space-y-4">
      <MasterCrudToolbar
        searchQuery={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari nama mata pelajaran atau kelompok..."
        filterJenjang={filterJenjang}
        onFilterJenjangChange={setFilterJenjang}
        filterKelas={filterKelas}
        onFilterKelasChange={setFilterKelas}
        selectedCount={selectedIds.length}
        onBulkDelete={() =>
          setConfirmDelete({
            ids: selectedIds,
            label: `Hapus ${selectedIds.length} mata pelajaran terpilih? Penugasan & nilai terkait juga akan terhapus.`,
          })
        }
        onOpenManualAdd={() => {
          setForm(EMPTY_FORM);
          setIsCustomKelompok(false);
          setFormOpen(true);
        }}
        manualAddLabel="Tambah Mapel Manual"
        onOpenTemplateModal={() => setTemplateOpen(true)}
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={(e) =>
                      setSelectedIds(e.target.checked ? filtered.map((m) => m.id) : [])
                    }
                    className="h-4 w-4 rounded border-slate-300 text-emerald-700"
                    aria-label="Pilih semua mapel"
                  />
                </th>
                <th className="px-4 py-3">Nama Mata Pelajaran / Kitab</th>
                <th className="px-4 py-3">Kelompok</th>
                <th className="px-4 py-3">Marhalah &amp; Kelas</th>
                <th className="px-4 py-3 text-right">KKM</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                    Belum ada mata pelajaran untuk filter ini.
                  </td>
                </tr>
              ) : (
                filtered.map((m) => (
                  <tr key={m.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(m.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, m.id] : prev.filter((id) => id !== m.id),
                          )
                        }
                        className="h-4 w-4 rounded border-slate-300 text-emerald-700"
                        aria-label={`Pilih ${m.nama}`}
                      />
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{m.nama}</td>
                    <td className="px-4 py-3 text-slate-600">{m.kelompok}</td>
                    <td className="px-4 py-3 text-slate-700">
                      MDT. {m.jenjang} · Kelas {m.kelas}
                    </td>
                    <td className="font-mono-tabular px-4 py-3 text-right font-semibold text-slate-900">
                      {m.kkm}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setForm({...m});
                            setIsCustomKelompok(!KELOMPOK_OPTIONS.includes(m.kelompok));
                            setFormOpen(true);
                          }}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                          title="Edit Mapel"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              ids: [m.id],
                              label: `Hapus mata pelajaran "${m.nama}" (MDT. ${m.jenjang} Kelas ${m.kelas})?`,
                            })
                          }
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                          title="Hapus Mapel"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {formOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {form.id ? 'Edit Mata Pelajaran' : 'Tambah Mata Pelajaran'}
              </h3>
              <button
                type="button"
                onClick={() => setFormOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nama Mata Pelajaran / Kitab *
                </label>
                <input
                  type="text"
                  required
                  value={form.nama}
                  onChange={(e) => setForm({...form, nama: e.target.value})}
                  placeholder="Contoh: Fathul Qarib (Fiqih)"
                  className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Kelompok</label>
                  <select
                    value={isCustomKelompok ? CUSTOM_KELOMPOK_VALUE : form.kelompok}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === CUSTOM_KELOMPOK_VALUE) {
                        setIsCustomKelompok(true);
                        setForm((prev) => ({
                          ...prev,
                          kelompok: KELOMPOK_OPTIONS.includes(prev.kelompok) ? '' : prev.kelompok,
                        }));
                      } else {
                        setIsCustomKelompok(false);
                        setForm((prev) => ({...prev, kelompok: val}));
                      }
                    }}
                    className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                  >
                    {KELOMPOK_OPTIONS.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                    <option value={CUSTOM_KELOMPOK_VALUE}>Isi Sendiri...</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">KKM</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={form.kkm}
                    onChange={(e) => setForm({...form, kkm: Number(e.target.value)})}
                    className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                  />
                </div>
              </div>

              {isCustomKelompok ? (
                <div>
                  <label className="mb-1 block text-xs font-semibold text-[#0B5D3B]">
                    Nama Kelompok (Isi Sendiri) *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.kelompok}
                    onChange={(e) => setForm({...form, kelompok: e.target.value})}
                    placeholder="Contoh: Tahfidz / Tarikh / Muatan Lokal"
                    className="min-h-[42px] w-full rounded-lg border border-[#0B5D3B]/40 bg-emerald-50/30 px-3 text-sm"
                  />
                </div>
              ) : null}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Marhalah</label>
                  <select
                    value={form.jenjang}
                    onChange={(e) => {
                      const j = e.target.value as Jenjang;
                      const maxK = j === 'Wustho' ? 3 : 6;
                      setForm({...form, jenjang: j, kelas: Math.min(form.kelas, maxK)});
                    }}
                    className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                  >
                    <option value="Ula">MDT. Ula</option>
                    <option value="Wustho">MDT. Wustho</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Kelas</label>
                  <select
                    value={form.kelas}
                    onChange={(e) => setForm({...form, kelas: Number(e.target.value)})}
                    className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                  >
                    {getAvailableKelas(form.jenjang).map((k) => (
                      <option key={k} value={k}>
                        Kelas {k}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setFormOpen(false)}
                  className="min-h-[42px] rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-lg bg-emerald-700 px-5 py-2 text-sm font-medium text-white hover:bg-emerald-800"
                >
                  Simpan Mapel
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <TemplateImportModal
        open={templateOpen}
        kind="mapel"
        onClose={() => setTemplateOpen(false)}
        onImportRows={handleImportRows}
      />

      <ConfirmModal
        open={!!confirmDelete}
        title="Konfirmasi Hapus Mata Pelajaran"
        description={confirmDelete?.label || ''}
        onConfirm={handleDeleteConfirmed}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
