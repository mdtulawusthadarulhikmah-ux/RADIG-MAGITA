import {Pencil, Trash2, X} from 'lucide-react';
import {FormEvent, useMemo, useState} from 'react';
import {AppData, Jenjang, Student} from '../../types/madita';
import {
  normalizeCompareText,
  normalizeJenjang,
  parseKelasNumber,
  pickField,
} from '../../utils/excelTemplate';
import {createId, getAvailableKelas} from '../../utils/raportHelpers';
import {ConfirmModal} from '../ConfirmModal';
import {MasterCrudToolbar} from '../MasterCrudToolbar';
import {ImportSummaryResult, TemplateImportModal} from '../TemplateImportModal';

interface SiswaViewProps {
  data: AppData;
  onUpdateData: (
    updater: (prev: AppData) => AppData,
    options?: {rethrow?: boolean},
  ) => Promise<void> | void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

const EMPTY_FORM = {
  id: '',
  nis: '',
  nisn: '',
  nama: '',
  jenisKelamin: 'L' as 'L' | 'P',
  jenjang: 'Ula' as Jenjang,
  kelas: 1,
  namaWali: '',
};

export function SiswaView({data, onUpdateData, onNotify}: SiswaViewProps) {
  const [search, setSearch] = useState('');
  const [filterJenjang, setFilterJenjang] = useState<Jenjang | 'Semua'>('Semua');
  const [filterKelas, setFilterKelas] = useState<number | 'Semua'>('Semua');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState<{ids: string[]; label: string} | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.students.filter((st) => {
      if (filterJenjang !== 'Semua' && st.jenjang !== filterJenjang) return false;
      if (filterKelas !== 'Semua' && st.kelas !== filterKelas) return false;
      if (!q) return true;
      return (
        st.nama.toLowerCase().includes(q) ||
        st.nis.toLowerCase().includes(q) ||
        st.nisn.toLowerCase().includes(q) ||
        st.namaWali.toLowerCase().includes(q)
      );
    });
  }, [data.students, search, filterJenjang, filterKelas]);

  const openAdd = () => {
    setForm(EMPTY_FORM);
    setFormOpen(true);
  };

  const openEdit = (st: Student) => {
    setForm({...st});
    setFormOpen(true);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!form.nis.trim() || !form.nama.trim()) {
      onNotify('error', 'Data belum lengkap', 'NIS dan Nama Santri wajib diisi.');
      return;
    }

    try {
      await onUpdateData(
        (prev) => {
          const payload: Student = {
            id: form.id || createId('st'),
            nis: form.nis.trim(),
            nisn: form.nisn.trim(),
            nama: form.nama.trim(),
            jenisKelamin: form.jenisKelamin,
            jenjang: form.jenjang,
            kelas: form.kelas,
            namaWali: form.namaWali.trim() || '-',
          };
          const exists = prev.students.some((s) => s.id === payload.id);
          return {
            ...prev,
            students: exists
              ? prev.students.map((s) => (s.id === payload.id ? payload : s))
              : [...prev.students, payload],
          };
        },
        {rethrow: true},
      );

      onNotify('success', form.id ? 'Data santri diperbarui' : 'Santri baru ditambahkan', form.nama);
      setFormOpen(false);
    } catch {
      // Notifikasi kegagalan sudah ditampilkan oleh sinkronisasi Firebase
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
          students: prev.students.filter((s) => !targetSet.has(s.id)),
          scores: prev.scores.filter((sc) => !targetSet.has(sc.studentId)),
          monthlyAttendance: prev.monthlyAttendance.filter((ma) => !targetSet.has(ma.studentId)),
          attendanceNotes: prev.attendanceNotes.filter((att) => !targetSet.has(att.studentId)),
        }),
        {rethrow: true},
      );
      setSelectedIds((prev) => prev.filter((id) => !targetSet.has(id)));
      onNotify('success', 'Data santri dihapus', `${count} santri berhasil dihapus.`);
      setConfirmDelete(null);
    } catch {
      // Pertahankan dialog agar pengguna tahu penghapusan gagal tersimpan
    }
  };

  const cleanIdentifier = (val: string): string => {
    const t = val.trim();
    if (!t) return '';
    const lower = t.toLowerCase();
    if (
      ['-', '—', '--', '---', '0', 'n/a', 'na', 'null', 'none', 'kosong', '.'].includes(lower) ||
      /^[-—_.]+$/.test(t)
    ) {
      return '';
    }
    return t;
  };

  const handleImportRows = async (rows: Record<string, string>[]): Promise<ImportSummaryResult> => {
    let added = 0;
    let updated = 0;
    let skipped = 0;

    try {
      await onUpdateData(
        (prev) => {
          const list = [...prev.students];
          let autoCounter = list.length + 1;
          for (const row of rows) {
            const nama = pickField(
              row,
              ['nama santri', 'nama siswa', 'nama lengkap santri', 'nama lengkap', 'nama_lengkap', 'nama'],
              ['wali', 'orang tua', 'ortu', 'ayah', 'ibu'],
            ).trim();
            if (!nama) {
              skipped++;
              continue;
            }

            const rawNis = cleanIdentifier(
              pickField(
                row,
                ['nis', 'nis santri', 'no induk', 'no. induk', 'nomor induk', 'id santri'],
                ['nisn'],
              ),
            );
            const nisn = cleanIdentifier(pickField(row, ['nisn']));
            const jenjang = normalizeJenjang(pickField(row, ['marhalah', 'jenjang', 'tingkat']));
            const parsedKelas = parseKelasNumber(pickField(row, ['kelas', 'kls']), jenjang);
            const jkRaw = pickField(row, ['l/p', 'jk', 'jenis kelamin', 'kelamin']).toUpperCase();
            const jenisKelamin: 'L' | 'P' =
              jkRaw.startsWith('P') || jkRaw.includes('PEREMPUAN') || jkRaw.includes('WANITA')
                ? 'P'
                : 'L';
            const namaWali =
              pickField(row, ['nama orang tua/wali', 'nama wali', 'orang tua', 'wali']).trim() ||
              '-';

            let nis = rawNis || nisn;
            const normNama = normalizeCompareText(nama);

            // Cocokkan santri yang sama berdasarkan Nama + Marhalah + Kelas (NIS ganda tetap terbaca sebagai santri terpisah bila namanya berbeda)
            const idx = list.findIndex(
              (s) =>
                normalizeCompareText(s.nama) === normNama &&
                s.jenjang === jenjang &&
                s.kelas === parsedKelas &&
                (!nis || !s.nis.trim() || s.nis.trim() === nis),
            );

            if (!nis) {
              if (idx >= 0) {
                nis = list[idx].nis;
              } else {
                const prefix = jenjang === 'Wustho' ? '261' : '260';
                nis = `${prefix}${parsedKelas}${String(autoCounter++).padStart(3, '0')}`;
                while (list.some((s) => s.nis === nis)) {
                  nis = `${prefix}${parsedKelas}${String(autoCounter++).padStart(3, '0')}`;
                }
              }
            }

            if (idx >= 0) {
              list[idx] = {
                ...list[idx],
                nis,
                nisn: nisn || list[idx].nisn,
                nama,
                jenisKelamin,
                jenjang,
                kelas: parsedKelas,
                namaWali,
              };
              updated++;
            } else {
              list.push({
                id: createId('st'),
                nis,
                nisn,
                nama,
                jenisKelamin,
                jenjang,
                kelas: parsedKelas,
                namaWali,
              });
              added++;
            }
          }
          return {...prev, students: list};
        },
        {rethrow: true},
      );

      onNotify('success', 'Impor Santri Selesai', `${added} ditambah, ${updated} diperbarui.`);
      return {added, updated, skipped};
    } catch (err) {
      return {
        added: 0,
        updated: 0,
        skipped: rows.length,
        error: err instanceof Error ? err.message : 'Gagal menyimpan data santri ke database.',
      };
    }
  };

  const allSelected = filtered.length > 0 && filtered.every((s) => selectedIds.includes(s.id));

  return (
    <div className="space-y-4">
      <MasterCrudToolbar
        searchQuery={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari NIS, NISN, nama santri, atau wali..."
        filterJenjang={filterJenjang}
        onFilterJenjangChange={setFilterJenjang}
        filterKelas={filterKelas}
        onFilterKelasChange={setFilterKelas}
        selectedCount={selectedIds.length}
        onBulkDelete={() =>
          setConfirmDelete({
            ids: selectedIds,
            label: `Hapus ${selectedIds.length} santri terpilih beserta nilai & catatannya?`,
          })
        }
        onOpenManualAdd={openAdd}
        manualAddLabel="Tambah Santri Manual"
        onOpenTemplateModal={() => setTemplateOpen(true)}
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={(e) =>
                      setSelectedIds(e.target.checked ? filtered.map((s) => s.id) : [])
                    }
                    className="h-4 w-4 rounded border-slate-300 text-emerald-700"
                    aria-label="Pilih semua santri"
                  />
                </th>
                <th className="px-4 py-3">NIS / NISN</th>
                <th className="px-4 py-3">Nama Santri</th>
                <th className="px-4 py-3">L/P</th>
                <th className="px-4 py-3">Marhalah &amp; Kelas</th>
                <th className="px-4 py-3">Orang Tua / Wali</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                    Tidak ada data santri yang sesuai dengan filter.
                  </td>
                </tr>
              ) : (
                filtered.map((st) => (
                  <tr key={st.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(st.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, st.id] : prev.filter((id) => id !== st.id),
                          )
                        }
                        className="h-4 w-4 rounded border-slate-300 text-emerald-700"
                        aria-label={`Pilih ${st.nama}`}
                      />
                    </td>
                    <td className="font-mono-tabular px-4 py-3 text-xs text-slate-700">
                      <div className="font-semibold text-slate-900">{st.nis}</div>
                      <div className="text-slate-400">{st.nisn || '-'}</div>
                    </td>
                    <td className="px-4 py-3 font-medium text-slate-900">{st.nama}</td>
                    <td className="px-4 py-3 text-slate-600">{st.jenisKelamin}</td>
                    <td className="px-4 py-3 text-slate-700">
                      MDT. {st.jenjang} · Kelas {st.kelas}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{st.namaWali}</td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(st)}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                          title="Edit Santri"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              ids: [st.id],
                              label: `Hapus santri "${st.nama}" (NIS ${st.nis})?`,
                            })
                          }
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                          title="Hapus Santri"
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

      {/* Modal Tambah/Edit Manual */}
      {formOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {form.id ? 'Edit Data Santri' : 'Tambah Santri Baru'}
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
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">NIS *</label>
                  <input
                    type="text"
                    required
                    value={form.nis}
                    onChange={(e) => setForm({...form, nis: e.target.value})}
                    className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">NISN</label>
                  <input
                    type="text"
                    value={form.nisn}
                    onChange={(e) => setForm({...form, nisn: e.target.value})}
                    className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nama Lengkap Santri *
                </label>
                <input
                  type="text"
                  required
                  value={form.nama}
                  onChange={(e) => setForm({...form, nama: e.target.value})}
                  className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">L / P</label>
                  <select
                    value={form.jenisKelamin}
                    onChange={(e) =>
                      setForm({...form, jenisKelamin: e.target.value as 'L' | 'P'})
                    }
                    className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                  >
                    <option value="L">Laki-laki (L)</option>
                    <option value="P">Perempuan (P)</option>
                  </select>
                </div>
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

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nama Orang Tua / Wali
                </label>
                <input
                  type="text"
                  value={form.namaWali}
                  onChange={(e) => setForm({...form, namaWali: e.target.value})}
                  placeholder="Contoh: Bpk. H. Abdus Salam"
                  className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                />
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
                  Simpan Santri
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <TemplateImportModal
        open={templateOpen}
        kind="siswa"
        onClose={() => setTemplateOpen(false)}
        onImportRows={handleImportRows}
      />

      <ConfirmModal
        open={!!confirmDelete}
        title="Konfirmasi Hapus Santri"
        description={confirmDelete?.label || ''}
        onConfirm={handleDeleteConfirmed}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
