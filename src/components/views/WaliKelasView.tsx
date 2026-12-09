import {Pencil, Trash2, X} from 'lucide-react';
import {FormEvent, useMemo, useState} from 'react';
import {AppData, Jenjang, WaliKelas} from '../../types/madita';
import {normalizeJenjang, pickField} from '../../utils/excelTemplate';
import {createId, getAvailableKelas} from '../../utils/raportHelpers';
import {ConfirmModal} from '../ConfirmModal';
import {MasterCrudToolbar} from '../MasterCrudToolbar';
import {TemplateImportModal} from '../TemplateImportModal';

interface WaliKelasViewProps {
  data: AppData;
  onUpdateData: (updater: (prev: AppData) => AppData) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

const EMPTY_FORM = {
  id: '',
  nama: '',
  nip: '',
  nik: '',
  username: '',
  password: '',
  jenjang: 'Ula' as Jenjang,
  kelas: 1,
  noHp: '',
};

export function WaliKelasView({data, onUpdateData, onNotify}: WaliKelasViewProps) {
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
    return data.waliKelasList.filter((w) => {
      if (filterJenjang !== 'Semua' && w.jenjang !== filterJenjang) return false;
      if (filterKelas !== 'Semua' && w.kelas !== filterKelas) return false;
      if (!q) return true;
      return (
        w.nama.toLowerCase().includes(q) ||
        w.nip.toLowerCase().includes(q) ||
        w.nik.toLowerCase().includes(q) ||
        w.username.toLowerCase().includes(q)
      );
    });
  }, [data.waliKelasList, search, filterJenjang, filterKelas]);

  const handleSave = (e: FormEvent) => {
    e.preventDefault();
    const uname = form.username.trim();
    if (!form.nama.trim() || !uname || !form.password.trim()) {
      onNotify('error', 'Data belum lengkap', 'Nama, Username, dan Password wajib diisi.');
      return;
    }
    if (/\s/.test(uname)) {
      onNotify('error', 'Username tidak valid', 'Username tidak boleh mengandung spasi.');
      return;
    }

    const dupUname = data.waliKelasList.find(
      (w) => w.username.toLowerCase() === uname.toLowerCase() && w.id !== form.id,
    );
    if (dupUname) {
      onNotify('error', 'Username sudah digunakan', `Username "${uname}" sudah dipakai.`);
      return;
    }

    const dupClass = data.waliKelasList.find(
      (w) => w.jenjang === form.jenjang && w.kelas === form.kelas && w.id !== form.id,
    );
    if (dupClass) {
      onNotify(
        'error',
        'Kelas sudah memiliki Wali Kelas',
        `MDT. ${form.jenjang} Kelas ${form.kelas} sudah diampu oleh ${dupClass.nama}. Hapus atau edit data tersebut terlebih dahulu.`,
      );
      return;
    }

    onUpdateData((prev) => {
      const payload: WaliKelas = {
        id: form.id || createId('wk'),
        nama: form.nama.trim(),
        nip: form.nip.trim(),
        nik: form.nik.trim(),
        username: uname,
        password: form.password.trim(),
        jenjang: form.jenjang,
        kelas: form.kelas,
        noHp: form.noHp.trim(),
      };
      const exists = prev.waliKelasList.some((w) => w.id === payload.id);
      return {
        ...prev,
        waliKelasList: exists
          ? prev.waliKelasList.map((w) => (w.id === payload.id ? payload : w))
          : [...prev.waliKelasList, payload],
      };
    });

    onNotify('success', form.id ? 'Data Wali Kelas diperbarui' : 'Wali Kelas ditambahkan', form.nama);
    setFormOpen(false);
  };

  const handleDeleteConfirmed = () => {
    if (!confirmDelete) return;
    const targetSet = new Set(confirmDelete.ids);
    onUpdateData((prev) => ({
      ...prev,
      waliKelasList: prev.waliKelasList.filter((w) => !targetSet.has(w.id)),
    }));
    setSelectedIds((prev) => prev.filter((id) => !targetSet.has(id)));
    onNotify('success', 'Wali Kelas dihapus', `${confirmDelete.ids.length} akun wali kelas dihapus.`);
    setConfirmDelete(null);
  };

  const handleImportRows = (rows: Record<string, string>[]) => {
    let added = 0;
    let updated = 0;
    let skipped = 0;

    onUpdateData((prev) => {
      const list = [...prev.waliKelasList];
      for (const row of rows) {
        const nama = pickField(row, ['nama lengkap & gelar', 'nama_lengkap', 'nama']);
        const username = pickField(row, ['username']).replace(/\s+/g, '');
        const password = pickField(row, ['password']) || '123456';
        if (!nama || !username) {
          skipped++;
          continue;
        }
        const nip = pickField(row, ['nip', 'nuptk']);
        const nik = pickField(row, ['nik']);
        const jenjang = normalizeJenjang(pickField(row, ['marhalah', 'jenjang']));
        const maxK = jenjang === 'Wustho' ? 3 : 6;
        const kelas = Math.min(maxK, Math.max(1, Number(pickField(row, ['kelas'])) || 1));
        const noHp = pickField(row, ['no hp', 'no_hp', 'hp']);

        const idx = list.findIndex(
          (w) =>
            w.username.toLowerCase() === username.toLowerCase() ||
            (w.jenjang === jenjang && w.kelas === kelas),
        );
        if (idx >= 0) {
          list[idx] = {...list[idx], nama, nip, nik, username, password, jenjang, kelas, noHp};
          updated++;
        } else {
          list.push({id: createId('wk'), nama, nip, nik, username, password, jenjang, kelas, noHp});
          added++;
        }
      }
      return {...prev, waliKelasList: list};
    });

    onNotify('success', 'Impor Wali Kelas Selesai', `${added} ditambah, ${updated} diperbarui.`);
    return {added, updated, skipped};
  };

  const allSelected = filtered.length > 0 && filtered.every((w) => selectedIds.includes(w.id));

  return (
    <div className="space-y-4">
      <MasterCrudToolbar
        searchQuery={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari nama, NIP, NIK, atau username wali kelas..."
        filterJenjang={filterJenjang}
        onFilterJenjangChange={setFilterJenjang}
        filterKelas={filterKelas}
        onFilterKelasChange={setFilterKelas}
        selectedCount={selectedIds.length}
        onBulkDelete={() =>
          setConfirmDelete({
            ids: selectedIds,
            label: `Hapus ${selectedIds.length} data Wali Kelas terpilih?`,
          })
        }
        onOpenManualAdd={() => {
          setForm(EMPTY_FORM);
          setFormOpen(true);
        }}
        manualAddLabel="Tambah Wali Kelas"
        onOpenTemplateModal={() => setTemplateOpen(true)}
      />

      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={allSelected}
                    onChange={(e) =>
                      setSelectedIds(e.target.checked ? filtered.map((w) => w.id) : [])
                    }
                    className="h-4 w-4 rounded border-slate-300 text-emerald-700"
                    aria-label="Pilih semua wali kelas"
                  />
                </th>
                <th className="px-4 py-3">Nama Lengkap &amp; Gelar</th>
                <th className="px-4 py-3">NIP / NUPTK (Masuk Raport)</th>
                <th className="px-4 py-3">NIK</th>
                <th className="px-4 py-3">Kelas Binaan</th>
                <th className="px-4 py-3">Username &amp; Password</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-slate-500">
                    Belum ada data wali kelas.
                  </td>
                </tr>
              ) : (
                filtered.map((w) => (
                  <tr key={w.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(w.id)}
                        onChange={(e) =>
                          setSelectedIds((prev) =>
                            e.target.checked ? [...prev, w.id] : prev.filter((id) => id !== w.id),
                          )
                        }
                        className="h-4 w-4 rounded border-slate-300 text-emerald-700"
                        aria-label={`Pilih ${w.nama}`}
                      />
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{w.nama}</div>
                      {w.noHp ? <div className="font-mono-tabular text-xs text-slate-400">{w.noHp}</div> : null}
                    </td>
                    <td className="font-mono-tabular px-4 py-3 text-xs font-semibold text-emerald-800">
                      {w.nip || '-'}
                    </td>
                    <td className="font-mono-tabular px-4 py-3 text-xs text-slate-500">
                      {w.nik || '-'}
                    </td>
                    <td className="px-4 py-3 text-slate-700">
                      MDT. {w.jenjang} · Kelas {w.kelas}
                    </td>
                    <td className="font-mono-tabular px-4 py-3 text-xs">
                      <span className="font-semibold text-slate-900">{w.username}</span>
                      <span className="mx-1.5 text-slate-300">/</span>
                      <span className="text-slate-500">{w.password}</span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setForm({...w, noHp: w.noHp || ''});
                            setFormOpen(true);
                          }}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                          title="Edit Wali Kelas"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              ids: [w.id],
                              label: `Hapus akun Wali Kelas "${w.nama}" (MDT. ${w.jenjang} Kelas ${w.kelas})?`,
                            })
                          }
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                          title="Hapus Wali Kelas"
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
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {form.id ? 'Edit Data Wali Kelas' : 'Tambah Wali Kelas Baru'}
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
                  Nama Lengkap &amp; Gelar *
                </label>
                <input
                  type="text"
                  required
                  value={form.nama}
                  onChange={(e) => setForm({...form, nama: e.target.value})}
                  placeholder="Contoh: Ust. Fathurrahman, S.Pd.I"
                  className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-emerald-800">
                    NIP / NUPTK (Dicetak ke Raport)
                  </label>
                  <input
                    type="text"
                    value={form.nip}
                    onChange={(e) => setForm({...form, nip: e.target.value})}
                    placeholder="Contoh: 198604152012011004"
                    className="min-h-[42px] w-full rounded-lg border border-emerald-200 bg-emerald-50/30 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    NIK (Kependudukan)
                  </label>
                  <input
                    type="text"
                    value={form.nik}
                    onChange={(e) => setForm({...form, nik: e.target.value})}
                    placeholder="Contoh: 3529151504860002"
                    className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Username Login *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.username}
                    onChange={(e) => setForm({...form, username: e.target.value})}
                    placeholder="Tanpa spasi (mis: wali.ula2)"
                    className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">
                    Password Login *
                  </label>
                  <input
                    type="text"
                    required
                    value={form.password}
                    onChange={(e) => setForm({...form, password: e.target.value})}
                    className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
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
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">No. HP</label>
                  <input
                    type="text"
                    value={form.noHp}
                    onChange={(e) => setForm({...form, noHp: e.target.value})}
                    placeholder="08..."
                    className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                  />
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
                  Simpan Wali Kelas
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <TemplateImportModal
        open={templateOpen}
        kind="wali_kelas"
        onClose={() => setTemplateOpen(false)}
        onImportRows={handleImportRows}
      />

      <ConfirmModal
        open={!!confirmDelete}
        title="Konfirmasi Hapus Wali Kelas"
        description={confirmDelete?.label || ''}
        onConfirm={handleDeleteConfirmed}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
