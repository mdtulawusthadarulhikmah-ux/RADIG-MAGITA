import {FileSpreadsheet, Link2, Pencil, Plus, Trash2, UserPlus, X} from 'lucide-react';
import {FormEvent, useMemo, useState} from 'react';
import {AppData, Guru, Jenjang, TeachingAssignment} from '../../types/madita';
import {normalizeJenjang, pickField} from '../../utils/excelTemplate';
import {createId, getAvailableKelas} from '../../utils/raportHelpers';
import {ConfirmModal} from '../ConfirmModal';
import {MasterCrudToolbar} from '../MasterCrudToolbar';
import {TemplateImportModal} from '../TemplateImportModal';

interface GuruViewProps {
  data: AppData;
  onUpdateData: (updater: (prev: AppData) => AppData) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, description?: string) => void;
}

const EMPTY_GURU_FORM = {
  id: '',
  nama: '',
  nip: '',
  nik: '',
  username: '',
  password: '',
  noHp: '',
};

export function GuruView({data, onUpdateData, onNotify}: GuruViewProps) {
  const [subView, setSubView] = useState<'guru' | 'penugasan'>('guru');
  const [search, setSearch] = useState('');
  const [filterJenjang, setFilterJenjang] = useState<Jenjang | 'Semua'>('Semua');
  const [filterKelas, setFilterKelas] = useState<number | 'Semua'>('Semua');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [selectedAssignIds, setSelectedAssignIds] = useState<string[]>([]);

  const [guruFormOpen, setGuruFormOpen] = useState(false);
  const [guruForm, setGuruForm] = useState(EMPTY_GURU_FORM);

  const [assignFormOpen, setAssignFormOpen] = useState(false);
  const [assignGuruId, setAssignGuruId] = useState(data.guruList[0]?.id || '');
  const [assignJenjang, setAssignJenjang] = useState<Jenjang>('Ula');
  const [assignKelas, setAssignKelas] = useState<number>(1);
  const [assignMapelId, setAssignMapelId] = useState('');

  const [templateKind, setTemplateKind] = useState<'guru' | 'penugasan' | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<{
    mode: 'guru' | 'penugasan';
    ids: string[];
    label: string;
  } | null>(null);

  const filteredGurus = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.guruList.filter((g) => {
      const myAssigns = data.assignments.filter((a) => a.guruId === g.id);
      if (filterJenjang !== 'Semua' || filterKelas !== 'Semua') {
        const matchAssign = myAssigns.some(
          (a) =>
            (filterJenjang === 'Semua' || a.jenjang === filterJenjang) &&
            (filterKelas === 'Semua' || a.kelas === filterKelas),
        );
        if (!matchAssign) return false;
      }
      if (!q) return true;
      const subjectNames = myAssigns
        .map((a) => data.subjects.find((m) => m.id === a.mapelId)?.nama || '')
        .join(' ')
        .toLowerCase();
      return (
        g.nama.toLowerCase().includes(q) ||
        g.nip.toLowerCase().includes(q) ||
        g.nik.toLowerCase().includes(q) ||
        g.username.toLowerCase().includes(q) ||
        subjectNames.includes(q)
      );
    });
  }, [data.guruList, data.assignments, data.subjects, search, filterJenjang, filterKelas]);

  const enrichedAssignments = useMemo(() => {
    const q = search.trim().toLowerCase();
    return data.assignments
      .map((a) => {
        const guru = data.guruList.find((g) => g.id === a.guruId);
        const mapel = data.subjects.find((m) => m.id === a.mapelId);
        return {
          ...a,
          guruNama: guru?.nama || 'Guru Terhapus',
          guruUsername: guru?.username || '-',
          mapelNama: mapel?.nama || 'Mapel Terhapus',
        };
      })
      .filter((row) => {
        if (filterJenjang !== 'Semua' && row.jenjang !== filterJenjang) return false;
        if (filterKelas !== 'Semua' && row.kelas !== filterKelas) return false;
        if (!q) return true;
        return (
          row.guruNama.toLowerCase().includes(q) ||
          row.guruUsername.toLowerCase().includes(q) ||
          row.mapelNama.toLowerCase().includes(q)
        );
      });
  }, [data.assignments, data.guruList, data.subjects, search, filterJenjang, filterKelas]);

  const mapelForSelection = useMemo(
    () => data.subjects.filter((m) => m.jenjang === assignJenjang && m.kelas === assignKelas),
    [data.subjects, assignJenjang, assignKelas],
  );

  const openAssignModal = (presetGuruId?: string) => {
    const targetGuru = presetGuruId || data.guruList[0]?.id || '';
    const defaultSubjects = data.subjects.filter((m) => m.jenjang === 'Ula' && m.kelas === 1);
    setAssignGuruId(targetGuru);
    setAssignJenjang('Ula');
    setAssignKelas(1);
    setAssignMapelId(defaultSubjects[0]?.id || '');
    setAssignFormOpen(true);
  };

  const handleSaveGuru = (e: FormEvent) => {
    e.preventDefault();
    const uname = guruForm.username.trim();
    if (!guruForm.nama.trim() || !uname || !guruForm.password.trim()) {
      onNotify('error', 'Data belum lengkap', 'Nama, Username, dan Password wajib diisi.');
      return;
    }
    if (/\s/.test(uname)) {
      onNotify('error', 'Username tidak valid', 'Username tidak boleh mengandung spasi.');
      return;
    }
    const dupUname = data.guruList.find(
      (g) => g.username.toLowerCase() === uname.toLowerCase() && g.id !== guruForm.id,
    );
    if (dupUname) {
      onNotify('error', 'Username sudah digunakan', `Username "${uname}" sudah dipakai.`);
      return;
    }

    const savedId = guruForm.id || createId('gr');
    onUpdateData((prev) => {
      const payload: Guru = {
        id: savedId,
        nama: guruForm.nama.trim(),
        nip: guruForm.nip.trim(),
        nik: guruForm.nik.trim(),
        username: uname,
        password: guruForm.password.trim(),
        noHp: guruForm.noHp.trim(),
      };
      const exists = prev.guruList.some((g) => g.id === payload.id);
      return {
        ...prev,
        guruList: exists
          ? prev.guruList.map((g) => (g.id === payload.id ? payload : g))
          : [...prev.guruList, payload],
      };
    });

    if (!assignGuruId) setAssignGuruId(savedId);
    onNotify('success', guruForm.id ? 'Data Guru diperbarui' : 'Guru Mapel ditambahkan', guruForm.nama);
    setGuruFormOpen(false);
  };

  const handleSaveAssignment = (e: FormEvent) => {
    e.preventDefault();
    if (!assignGuruId || !assignMapelId) {
      onNotify('error', 'Data belum lengkap', 'Pilih Guru dan Mata Pelajaran terlebih dahulu.');
      return;
    }
    const dup = data.assignments.find(
      (a) =>
        a.guruId === assignGuruId &&
        a.jenjang === assignJenjang &&
        a.kelas === assignKelas &&
        a.mapelId === assignMapelId,
    );
    if (dup) {
      onNotify('info', 'Penugasan sudah ada', 'Guru tersebut sudah mengampu mapel di kelas ini.');
      return;
    }
    const nextItem: TeachingAssignment = {
      id: createId('as'),
      guruId: assignGuruId,
      jenjang: assignJenjang,
      kelas: assignKelas,
      mapelId: assignMapelId,
    };
    onUpdateData((prev) => ({
      ...prev,
      assignments: [...prev.assignments, nextItem],
    }));
    onNotify('success', 'Penugasan Mapel disimpan', 'Langsung aktif pada login Guru Mapel.');
    setAssignFormOpen(false);
  };

  const handleDeleteConfirmed = () => {
    if (!confirmDelete) return;
    const targetSet = new Set(confirmDelete.ids);
    if (confirmDelete.mode === 'guru') {
      onUpdateData((prev) => ({
        ...prev,
        guruList: prev.guruList.filter((g) => !targetSet.has(g.id)),
        assignments: prev.assignments.filter((a) => !targetSet.has(a.guruId)),
      }));
      setSelectedIds((prev) => prev.filter((id) => !targetSet.has(id)));
      onNotify('success', 'Guru dihapus', `${confirmDelete.ids.length} akun guru & penugasannya dihapus.`);
    } else {
      onUpdateData((prev) => ({
        ...prev,
        assignments: prev.assignments.filter((a) => !targetSet.has(a.id)),
      }));
      setSelectedAssignIds((prev) => prev.filter((id) => !targetSet.has(id)));
      onNotify('success', 'Penugasan dihapus', `${confirmDelete.ids.length} penugasan guru dihapus.`);
    }
    setConfirmDelete(null);
  };

  const handleImportGuruRows = (rows: Record<string, string>[]) => {
    let added = 0;
    let updated = 0;
    let skipped = 0;

    onUpdateData((prev) => {
      const list = [...prev.guruList];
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
        const noHp = pickField(row, ['no hp', 'no_hp', 'hp']);
        const idx = list.findIndex((g) => g.username.toLowerCase() === username.toLowerCase());
        if (idx >= 0) {
          list[idx] = {...list[idx], nama, nip, nik, username, password, noHp};
          updated++;
        } else {
          list.push({id: createId('gr'), nama, nip, nik, username, password, noHp});
          added++;
        }
      }
      return {...prev, guruList: list};
    });

    onNotify('success', 'Impor Akun Guru Selesai', `${added} ditambah, ${updated} diperbarui.`);
    return {added, updated, skipped};
  };

  const handleImportAssignRows = (rows: Record<string, string>[]) => {
    let added = 0;
    let skipped = 0;

    onUpdateData((prev) => {
      const nextAssignments = [...prev.assignments];
      for (const row of rows) {
        const uname = pickField(row, ['username guru', 'username']);
        const namaGuru = pickField(row, ['nama guru', 'nama']);
        const jen = normalizeJenjang(pickField(row, ['marhalah', 'jenjang']));
        const maxK = jen === 'Wustho' ? 3 : 6;
        const kls = Math.min(maxK, Math.max(1, Number(pickField(row, ['kelas'])) || 1));
        const namaMapel = pickField(row, ['nama mata pelajaran', 'nama mapel', 'mapel']);

        const guru =
          prev.guruList.find((g) => g.username.toLowerCase() === uname.toLowerCase()) ||
          prev.guruList.find((g) => g.nama.toLowerCase() === namaGuru.toLowerCase());
        const mapel = prev.subjects.find(
          (m) => m.jenjang === jen && m.kelas === kls && m.nama.toLowerCase() === namaMapel.toLowerCase(),
        );

        if (!guru || !mapel) {
          skipped++;
          continue;
        }

        const exists = nextAssignments.some(
          (a) => a.guruId === guru.id && a.jenjang === jen && a.kelas === kls && a.mapelId === mapel.id,
        );
        if (!exists) {
          nextAssignments.push({
            id: createId('as'),
            guruId: guru.id,
            jenjang: jen,
            kelas: kls,
            mapelId: mapel.id,
          });
          added++;
        } else {
          skipped++;
        }
      }
      return {...prev, assignments: nextAssignments};
    });

    onNotify('success', 'Impor Penugasan Selesai', `${added} penugasan ditambahkan.`);
    return {added, updated: 0, skipped};
  };

  const allGuruSelected =
    filteredGurus.length > 0 && filteredGurus.every((g) => selectedIds.includes(g.id));
  const allAssignSelected =
    enrichedAssignments.length > 0 &&
    enrichedAssignments.every((a) => selectedAssignIds.includes(a.id));

  return (
    <div className="space-y-4">
      {/* Header Terpadu Guru & Penugasan Mapel (Tanpa Duplikasi Menu) */}
      <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Data Guru Mapel &amp; Penugasan Mengajar (Terpadu)
          </h3>
          <p className="mt-0.5 text-xs text-slate-500">
            Kelola akun guru sekaligus tugaskan mata pelajaran lintas kelas dan Marhalah Ula &amp;
            Wustho dalam satu halaman.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setSubView('guru')}
              className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                subView === 'guru'
                  ? 'bg-white text-[#0B5D3B] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Daftar Guru ({data.guruList.length})
            </button>
            <button
              type="button"
              onClick={() => setSubView('penugasan')}
              className={`min-h-[38px] rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                subView === 'penugasan'
                  ? 'bg-white text-[#0B5D3B] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Rincian Penugasan ({data.assignments.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => openAssignModal()}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-[#C9A227]/60 bg-[#C9A227]/15 px-3.5 py-2 text-xs font-semibold text-[#0B5D3B] hover:bg-[#C9A227]/25 whitespace-nowrap shrink-0"
          >
            <Link2 className="h-4 w-4" />
            Tambah Penugasan Mapel
          </button>

          <button
            type="button"
            onClick={() => setTemplateKind(subView === 'guru' ? 'guru' : 'penugasan')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#0B5D3B]" />
            Template {subView === 'guru' ? 'Guru' : 'Penugasan'}
          </button>
        </div>
      </div>

      <MasterCrudToolbar
        searchQuery={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari nama guru, NIP, username, atau nama mapel..."
        filterJenjang={filterJenjang}
        onFilterJenjangChange={setFilterJenjang}
        filterKelas={filterKelas}
        onFilterKelasChange={setFilterKelas}
        selectedCount={subView === 'guru' ? selectedIds.length : selectedAssignIds.length}
        onBulkDelete={() => {
          if (subView === 'guru') {
            setConfirmDelete({
              mode: 'guru',
              ids: selectedIds,
              label: `Hapus ${selectedIds.length} akun Guru terpilih beserta seluruh penugasannya?`,
            });
          } else {
            setConfirmDelete({
              mode: 'penugasan',
              ids: selectedAssignIds,
              label: `Hapus ${selectedAssignIds.length} penugasan guru terpilih?`,
            });
          }
        }}
        onOpenManualAdd={() => {
          if (subView === 'guru') {
            setGuruForm(EMPTY_GURU_FORM);
            setGuruFormOpen(true);
          } else {
            openAssignModal();
          }
        }}
        manualAddLabel={subView === 'guru' ? 'Tambah Guru Manual' : 'Tambah Penugasan Manual'}
        onOpenTemplateModal={() => setTemplateKind(subView === 'guru' ? 'guru' : 'penugasan')}
      />

      {subView === 'guru' ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={allGuruSelected}
                      onChange={(e) =>
                        setSelectedIds(e.target.checked ? filteredGurus.map((g) => g.id) : [])
                      }
                      className="h-4 w-4 rounded border-slate-300 text-[#0B5D3B]"
                      aria-label="Pilih semua guru"
                    />
                  </th>
                  <th className="px-4 py-3">Nama Lengkap &amp; Gelar</th>
                  <th className="px-4 py-3">NIP / NIK</th>
                  <th className="px-4 py-3">Username &amp; Password</th>
                  <th className="px-4 py-3">Mata Pelajaran Diampu (Ula &amp; Wustho)</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredGurus.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">
                      Belum ada data guru yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  filteredGurus.map((g) => {
                    const myAssigns = data.assignments.filter((a) => a.guruId === g.id);
                    return (
                      <tr key={g.id} className="align-top hover:bg-slate-50/70">
                        <td className="px-4 py-3.5">
                          <input
                            type="checkbox"
                            checked={selectedIds.includes(g.id)}
                            onChange={(e) =>
                              setSelectedIds((prev) =>
                                e.target.checked ? [...prev, g.id] : prev.filter((id) => id !== g.id),
                              )
                            }
                            className="h-4 w-4 rounded border-slate-300 text-[#0B5D3B]"
                            aria-label={`Pilih ${g.nama}`}
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{g.nama}</div>
                          {g.noHp ? (
                            <div className="font-mono-tabular text-xs text-slate-400">{g.noHp}</div>
                          ) : null}
                        </td>
                        <td className="font-mono-tabular px-4 py-3 text-xs text-slate-600">
                          <div>NIP: {g.nip || '-'}</div>
                          <div className="text-slate-400">NIK: {g.nik || '-'}</div>
                        </td>
                        <td className="font-mono-tabular px-4 py-3 text-xs">
                          <span className="font-semibold text-slate-900">{g.username}</span>
                          <span className="mx-1.5 text-slate-300">/</span>
                          <span className="text-slate-500">{g.password}</span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="space-y-1.5">
                            {myAssigns.length === 0 ? (
                              <span className="text-xs text-slate-400">Belum ada penugasan mapel</span>
                            ) : (
                              myAssigns.map((a) => {
                                const mp = data.subjects.find((m) => m.id === a.mapelId);
                                return (
                                  <div
                                    key={a.id}
                                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs"
                                  >
                                    <span className="text-slate-700">
                                      <strong className="text-[#0B5D3B]">
                                        {a.jenjang} Kls {a.kelas}
                                      </strong>{' '}
                                      · {mp?.nama || 'Mapel Terhapus'}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setConfirmDelete({
                                          mode: 'penugasan',
                                          ids: [a.id],
                                          label: `Hapus penugasan "${mp?.nama}" (${a.jenjang} Kelas ${a.kelas}) dari ${g.nama}?`,
                                        })
                                      }
                                      className="rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                                      title="Hapus penugasan ini"
                                    >
                                      <X className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                );
                              })
                            )}
                            <button
                              type="button"
                              onClick={() => openAssignModal(g.id)}
                              className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B5D3B] hover:underline"
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Tambah Mapel untuk Guru Ini
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setGuruForm({...g, noHp: g.noHp || ''});
                                setGuruFormOpen(true);
                              }}
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                              title="Edit Guru"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setConfirmDelete({
                                  mode: 'guru',
                                  ids: [g.id],
                                  label: `Hapus Guru "${g.nama}" beserta seluruh penugasannya?`,
                                })
                              }
                              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                              title="Hapus Guru"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="w-10 px-4 py-3">
                    <input
                      type="checkbox"
                      checked={allAssignSelected}
                      onChange={(e) =>
                        setSelectedAssignIds(
                          e.target.checked ? enrichedAssignments.map((r) => r.id) : [],
                        )
                      }
                      className="h-4 w-4 rounded border-slate-300 text-[#0B5D3B]"
                      aria-label="Pilih semua penugasan"
                    />
                  </th>
                  <th className="px-4 py-3">Guru Pengajar</th>
                  <th className="px-4 py-3">Marhalah &amp; Kelas</th>
                  <th className="px-4 py-3">Mata Pelajaran / Kitab</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {enrichedAssignments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-sm text-slate-500">
                      Belum ada penugasan guru yang sesuai.
                    </td>
                  </tr>
                ) : (
                  enrichedAssignments.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          checked={selectedAssignIds.includes(row.id)}
                          onChange={(e) =>
                            setSelectedAssignIds((prev) =>
                              e.target.checked ? [...prev, row.id] : prev.filter((id) => id !== row.id),
                            )
                          }
                          className="h-4 w-4 rounded border-slate-300 text-[#0B5D3B]"
                          aria-label={`Pilih penugasan ${row.guruNama}`}
                        />
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-slate-900">{row.guruNama}</div>
                        <div className="font-mono-tabular text-xs text-slate-400">
                          @{row.guruUsername}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        MDT. {row.jenjang} · Kelas {row.kelas}
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-900">{row.mapelNama}</td>
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDelete({
                              mode: 'penugasan',
                              ids: [row.id],
                              label: `Hapus penugasan "${row.guruNama}" pada mapel "${row.mapelNama}"?`,
                            })
                          }
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                          title="Hapus Penugasan"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Tambah/Edit Guru */}
      {guruFormOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">
                {guruForm.id ? 'Edit Akun Guru Mapel' : 'Tambah Guru Mapel Baru'}
              </h3>
              <button
                type="button"
                onClick={() => setGuruFormOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveGuru} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Nama Lengkap &amp; Gelar *
                </label>
                <input
                  type="text"
                  required
                  value={guruForm.nama}
                  onChange={(e) => setGuruForm({...guruForm, nama: e.target.value})}
                  className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">NIP / NUPTK</label>
                  <input
                    type="text"
                    value={guruForm.nip}
                    onChange={(e) => setGuruForm({...guruForm, nip: e.target.value})}
                    className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">NIK</label>
                  <input
                    type="text"
                    value={guruForm.nik}
                    onChange={(e) => setGuruForm({...guruForm, nik: e.target.value})}
                    className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Username *</label>
                  <input
                    type="text"
                    required
                    value={guruForm.username}
                    onChange={(e) => setGuruForm({...guruForm, username: e.target.value})}
                    className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Password *</label>
                  <input
                    type="text"
                    required
                    value={guruForm.password}
                    onChange={(e) => setGuruForm({...guruForm, password: e.target.value})}
                    className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">No. HP</label>
                  <input
                    type="text"
                    value={guruForm.noHp}
                    onChange={(e) => setGuruForm({...guruForm, noHp: e.target.value})}
                    className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setGuruFormOpen(false)}
                  className="min-h-[42px] rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-lg bg-[#0B5D3B] px-5 py-2 text-sm font-medium text-white hover:bg-[#094C30]"
                >
                  Simpan Guru
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal Tambah Penugasan Mapel */}
      {assignFormOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h3 className="text-base font-bold text-slate-900">Tambah Penugasan Mapel</h3>
              <button
                type="button"
                onClick={() => setAssignFormOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveAssignment} className="mt-4 space-y-3.5">
              <div>
                <div className="mb-1 flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">Pilih Guru Mapel</label>
                  <button
                    type="button"
                    onClick={() => {
                      setAssignFormOpen(false);
                      setGuruForm(EMPTY_GURU_FORM);
                      setGuruFormOpen(true);
                    }}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#0B5D3B] hover:underline"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Buat Akun Guru Baru
                  </button>
                </div>
                <select
                  value={assignGuruId}
                  onChange={(e) => setAssignGuruId(e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                >
                  {data.guruList.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.nama} (@{g.username})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold text-slate-700">Marhalah</label>
                  <select
                    value={assignJenjang}
                    onChange={(e) => {
                      const j = e.target.value as Jenjang;
                      const maxK = j === 'Wustho' ? 3 : 6;
                      const nk = Math.min(assignKelas, maxK);
                      setAssignJenjang(j);
                      setAssignKelas(nk);
                      const firstMp = data.subjects.find((m) => m.jenjang === j && m.kelas === nk);
                      setAssignMapelId(firstMp?.id || '');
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
                    value={assignKelas}
                    onChange={(e) => {
                      const nk = Number(e.target.value);
                      setAssignKelas(nk);
                      const firstMp = data.subjects.find(
                        (m) => m.jenjang === assignJenjang && m.kelas === nk,
                      );
                      setAssignMapelId(firstMp?.id || '');
                    }}
                    className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                  >
                    {getAvailableKelas(assignJenjang).map((k) => (
                      <option key={k} value={k}>
                        Kelas {k}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-semibold text-slate-700">
                  Mata Pelajaran (Tanpa Kode Mapel)
                </label>
                <select
                  value={assignMapelId}
                  onChange={(e) => setAssignMapelId(e.target.value)}
                  className="min-h-[42px] w-full rounded-lg border border-slate-200 px-3 text-sm"
                >
                  {mapelForSelection.length === 0 ? (
                    <option value="">Belum ada mapel di kelas ini</option>
                  ) : (
                    mapelForSelection.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.nama} ({m.kelompok})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="flex justify-end gap-2 pt-3">
                <button
                  type="button"
                  onClick={() => setAssignFormOpen(false)}
                  className="min-h-[42px] rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="min-h-[42px] rounded-lg bg-[#0B5D3B] px-5 py-2 text-sm font-medium text-white hover:bg-[#094C30]"
                >
                  Simpan Penugasan
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {templateKind ? (
        <TemplateImportModal
          open={true}
          kind={templateKind}
          onClose={() => setTemplateKind(null)}
          onImportRows={templateKind === 'guru' ? handleImportGuruRows : handleImportAssignRows}
        />
      ) : null}

      <ConfirmModal
        open={!!confirmDelete}
        title={
          confirmDelete?.mode === 'guru'
            ? 'Konfirmasi Hapus Guru Mapel'
            : 'Konfirmasi Hapus Penugasan Mapel'
        }
        description={confirmDelete?.label || ''}
        onConfirm={handleDeleteConfirmed}
        onCancel={() => setConfirmDelete(null)}
      />
    </div>
  );
}
