import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, Plus } from 'lucide-react'
import { briefApi, type PlannerColumn, type PlannerColumnType, type PlannerData } from '@/services/workflow.service'
import { Button, Card, ErrorState, Field, inputClass, LoadingState, Modal, Page, PageHeader, textareaClass } from '@/components/ui/kit'
import { useToast } from '@/components/ui/toast-context'
import { StatusChip } from '@/components/workflow/TaskBits'
import { cx } from '@/lib/cx'
import { errorMessage, toDateInput, type TaskStatus } from '@/lib/format'

interface RowState {
  taskId?: string
  status?: TaskStatus
  takenOver?: boolean
  deadline: string
  platform: string
  format: string
  title: string
  description: string
  freelancerId: string
  values: Record<string, string>
}

type FixedKey = 'deadline' | 'platform' | 'format' | 'title' | 'description' | 'freelancerId' | 'status'
type GridColumn =
  | { kind: 'fixed'; key: FixedKey; name: string; width: number }
  | { kind: 'custom'; column: PlannerColumn; width: number }

const FIXED: GridColumn[] = [
  { kind: 'fixed', key: 'deadline', name: 'Tanggal', width: 128 },
  { kind: 'fixed', key: 'platform', name: 'Platform', width: 92 },
  { kind: 'fixed', key: 'format', name: 'Jenis', width: 86 },
  { kind: 'fixed', key: 'title', name: 'Judul / Tema', width: 150 },
  { kind: 'fixed', key: 'description', name: 'Arahan Konten', width: 200 },
  { kind: 'fixed', key: 'freelancerId', name: 'Freelancer', width: 118 },
  { kind: 'fixed', key: 'status', name: 'Status', width: 164 },
]
const TYPE_LABEL: Record<PlannerColumnType, string> = { TEXT: 'Teks', DATE: 'Tanggal', SELECT: 'Pilihan', URL: 'Tautan', NUMBER: 'Angka' }
const MIN_ROWS = 10
const letter = (i: number) => (i < 26 ? String.fromCharCode(65 + i) : String.fromCharCode(64 + Math.floor(i / 26)) + String.fromCharCode(65 + (i % 26)))
const emptyRow = (): RowState => ({ deadline: '', platform: '', format: '', title: '', description: '', freelancerId: '', values: {} })
const isFilled = (r: RowState) =>
  !!(r.taskId || r.deadline || r.platform || r.format || r.title || r.description || r.freelancerId || Object.values(r.values).some(Boolean))

/** FH-10c..g / MH-10c..g Content Planner: rows are the brief's production tasks. */
export default function ContentPlannerPage() {
  const { id = '' } = useParams()
  const { data, isLoading, isError, refetch } = useQuery({ queryKey: ['planner', id], queryFn: () => briefApi.planner(id) })
  if (isLoading) return <Page><LoadingState /></Page>
  if (isError || !data) return <Page><ErrorState message="Brief tidak ditemukan atau gagal dimuat." onRetry={() => refetch()} /></Page>
  // Remount the editor whenever the server copy changes (after Simpan).
  return <PlannerEditor key={data.brief.updatedAt} data={data} />
}

function PlannerEditor({ data }: { data: PlannerData }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [columns, setColumns] = useState<PlannerColumn[]>(data.columns)
  const [rows, setRows] = useState<RowState[]>(() => {
    const loaded = data.rows.map<RowState>((r) => ({
      taskId: r.taskId,
      status: r.status,
      takenOver: r.takenOver,
      deadline: r.deadline ? toDateInput(new Date(r.deadline)) : '',
      platform: r.platform ?? '',
      format: r.format ?? '',
      title: r.title,
      description: r.description ?? '',
      freelancerId: r.freelancer?.role === 'FREELANCER' ? r.freelancer.id : '',
      values: r.values,
    }))
    return [...loaded, ...Array.from({ length: Math.max(0, MIN_ROWS - loaded.length) }, emptyRow)]
  })
  const [content, setContent] = useState(data.brief.content)
  const [active, setActive] = useState<{ row: number; col: number }>({ row: 0, col: 0 })
  const [dirty, setDirty] = useState(false)
  const [addingColumn, setAddingColumn] = useState(false)
  const [newColumn, setNewColumn] = useState({ name: '', type: 'TEXT' as PlannerColumnType, options: '' })
  const [error, setError] = useState('')
  const initialDeadlines = useMemo(() => new Map(data.rows.map((r) => [r.taskId, r.deadline ? toDateInput(new Date(r.deadline)) : ''])), [data.rows])

  const grid: GridColumn[] = [...FIXED, ...columns.map<GridColumn>((c) => ({ kind: 'custom', column: c, width: 150 }))]
  const freelancerName = (fid: string) => data.freelancers.find((f) => f.id === fid)?.name ?? ''

  const read = (r: RowState, c: GridColumn): string => {
    if (c.kind === 'custom') return r.values[c.column.id] ?? ''
    if (c.key === 'freelancerId') return freelancerName(r.freelancerId)
    if (c.key === 'status') return ''
    return r[c.key]
  }
  const write = (rowIndex: number, c: GridColumn, value: string) => {
    if (c.kind === 'fixed' && c.key === 'status') return
    setRows((prev) =>
      prev.map((r, i) => {
        if (i !== rowIndex) return r
        if (c.kind === 'custom') return { ...r, values: { ...r.values, [c.column.id]: value } }
        return { ...r, [c.key]: value }
      }),
    )
    setDirty(true)
  }
  const locked = (r: RowState, c: GridColumn) =>
    c.kind === 'fixed' && (c.key === 'status' || (r.status === 'COMPLETED' && (c.key === 'deadline' || c.key === 'freelancerId')) || (r.takenOver && c.key === 'freelancerId'))

  const save = useMutation({
    mutationFn: () => {
      const filled = rows.filter(isFilled)
      const missingTitle = filled.findIndex((r) => !r.title.trim())
      if (missingTitle >= 0) throw new Error(`Baris ${rows.indexOf(filled[missingTitle]) + 1}: Judul / Tema wajib diisi`)
      return briefApi.savePlanner(data.brief.id, {
        content,
        columns,
        rows: filled.map((r) => ({
          ...(r.taskId && { taskId: r.taskId }),
          // Only send a changed date so old rows don't trip "tenggat ≥ hari ini".
          ...(!(r.taskId && initialDeadlines.get(r.taskId) === r.deadline) && {
            deadline: r.deadline ? new Date(`${r.deadline}T23:59:00`).toISOString() : null,
          }),
          platform: r.platform.trim() || null,
          format: r.format.trim() || null,
          title: r.title.trim(),
          description: r.description.trim() || null,
          freelancerId: r.freelancerId || null,
          values: Object.fromEntries(Object.entries(r.values).filter(([, v]) => v !== '')),
        })),
      })
    },
    onSuccess: (res) => {
      setError('')
      setDirty(false)
      toast(`Content planner disimpan (${res.data.created} baru, ${res.data.updated} diperbarui).`)
      qc.invalidateQueries({ queryKey: ['planner', data.brief.id] })
      qc.invalidateQueries({ queryKey: ['briefs'] })
      qc.invalidateQueries({ queryKey: ['kanban'] })
    },
    onError: (e) => setError(e instanceof Error && !('isAxiosError' in e) ? e.message : errorMessage(e)),
  })

  const addColumn = () => {
    const name = newColumn.name.trim()
    if (!name) return
    const id = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 24) || 'kolom'}-${Date.now().toString(36)}`
    const options = newColumn.type === 'SELECT' ? newColumn.options.split(',').map((o) => o.trim()).filter(Boolean) : undefined
    setColumns((c) => [...c, { id, name, type: newColumn.type, ...(options && { options }) }])
    setNewColumn({ name: '', type: 'TEXT', options: '' })
    setAddingColumn(false)
    setDirty(true)
    toast(`Kolom "${name}" ditambahkan.`)
  }

  const activeColumn = grid[active.col]
  const activeRow = rows[active.row]
  const filledCount = rows.filter(isFilled).length
  const cellClass = 'h-10 w-full bg-transparent px-2 text-[13px] text-[#1E293B] outline-none'

  return (
    <Page>
      <PageHeader
        back={{ to: '/content', label: 'Konten dan Brief' }}
        title={data.brief.title}
        subtitle={`Content planner · ${data.brief.project.branch?.name ?? data.brief.project.name} · ${filledCount ? `${filledCount} konten` : 'kosong · klik sel untuk mengisi'}`}
        actions={<Button loading={save.isPending} disabled={!dirty} onClick={() => save.mutate()}>Simpan</Button>}
      />
      {error && <p role="alert" className="rounded-xl bg-[#FEF2F2] px-4 py-3 text-sm font-medium text-[#B91C1C]">{error}</p>}
      <Card className="p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <Link to="/content" className="flex items-center gap-1 text-sm text-[#475569] hover:text-[#6C2BD9]"><ChevronLeft size={16} /> Semua Brief</Link>
          <div className="flex gap-3">
            <Button variant="outline" className="border-[#0369A1] text-[#0369A1]" onClick={() => { setRows((r) => [...r, emptyRow()]); setDirty(true) }}>Tambah Baris</Button>
            <Button variant="outline" className="border-[#0369A1] text-[#0369A1]" onClick={() => setAddingColumn(true)}>Tambah Kolom</Button>
          </div>
        </div>

        {/* Formula bar */}
        <div className="mb-3 flex items-center gap-3 rounded-xl border border-[#E5E7EB] bg-[#F8F9FA] px-3 py-2 text-sm">
          <span className="rounded-md bg-[#EDE9FE] px-3 py-1 font-semibold text-[#6C2BD9]">{letter(active.col)}{active.row + 1}</span>
          <span className="italic text-[#64748B]">fx</span>
          <input
            aria-label="Isi sel aktif"
            className="flex-1 bg-transparent outline-none disabled:text-[#94A3B8]"
            disabled={!activeRow || !activeColumn || locked(activeRow, activeColumn) || (activeColumn.kind === 'fixed' && activeColumn.key === 'freelancerId')}
            value={activeRow && activeColumn ? read(activeRow, activeColumn) : ''}
            onChange={(e) => activeColumn && write(active.row, activeColumn, e.target.value)}
          />
        </div>

        <div className="overflow-x-auto">
          <table className="table-fixed border-collapse text-left" style={{ width: 40 + grid.reduce((s, c) => s + c.width, 0) + 32 }}>
            <colgroup>
              <col style={{ width: 40 }} />
              {grid.map((c, i) => <col key={i} style={{ width: c.width }} />)}
              <col style={{ width: 32 }} />
            </colgroup>
            <thead>
              <tr className="text-[11px] text-[#64748B]">
                <th className="w-10 border border-[#E5E7EB] bg-[#F8F9FA]" />
                {grid.map((c, i) => (
                  <th key={i} style={{ width: c.width }} className={cx('border border-[#E5E7EB] py-1 text-center font-medium', i === active.col ? 'bg-[#EDE9FE] text-[#6C2BD9]' : 'bg-[#F8F9FA]')}>{letter(i)}</th>
                ))}
                <th rowSpan={2} className="w-8 border border-[#E5E7EB] bg-[#F3EEFD]">
                  <button type="button" aria-label="Tambah kolom" onClick={() => setAddingColumn(true)} className="flex h-full w-full items-center justify-center text-[#6C2BD9]"><Plus size={16} /></button>
                </th>
              </tr>
              <tr className="text-[13px] font-semibold text-[#1E293B]">
                <th className="border border-[#E5E7EB] bg-white" />
                {grid.map((c, i) => (
                  <th key={i} className="border border-[#E5E7EB] bg-white px-2 py-2" title={c.kind === 'custom' ? TYPE_LABEL[c.column.type] : undefined}>
                    {c.kind === 'fixed' ? c.name : c.column.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri}>
                  <td className={cx('border border-[#E5E7EB] text-center text-[11px]', ri === active.row ? 'bg-[#EDE9FE] text-[#6C2BD9]' : 'bg-[#F8F9FA] text-[#64748B]')}>{ri + 1}</td>
                  {grid.map((c, ci) => {
                    const selected = ri === active.row && ci === active.col
                    const disabled = locked(r, c)
                    const focus = () => setActive({ row: ri, col: ci })
                    let cell: React.ReactNode
                    if (c.kind === 'fixed' && c.key === 'status') {
                      cell = r.status ? <span className="px-2"><StatusChip status={r.status} /></span> : null
                    } else if (c.kind === 'fixed' && c.key === 'freelancerId') {
                      cell = (
                        <select aria-label={`Freelancer baris ${ri + 1}`} disabled={disabled} onFocus={focus} className={cellClass} value={r.freelancerId} onChange={(e) => write(ri, c, e.target.value)}>
                          <option value="">—</option>
                          {data.freelancers.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                        </select>
                      )
                    } else if (c.kind === 'custom' && c.column.type === 'SELECT') {
                      cell = (
                        <select aria-label={`${c.column.name} baris ${ri + 1}`} onFocus={focus} className={cellClass} value={read(r, c)} onChange={(e) => write(ri, c, e.target.value)}>
                          <option value="">—</option>
                          {(c.column.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
                        </select>
                      )
                    } else {
                      const type =
                        (c.kind === 'fixed' && c.key === 'deadline') || (c.kind === 'custom' && c.column.type === 'DATE')
                          ? 'date'
                          : c.kind === 'custom' && c.column.type === 'NUMBER'
                            ? 'number'
                            : c.kind === 'custom' && c.column.type === 'URL'
                              ? 'url'
                              : 'text'
                      cell = (
                        <input
                          aria-label={`${c.kind === 'fixed' ? c.name : c.column.name} baris ${ri + 1}`}
                          type={type}
                          disabled={disabled}
                          onFocus={focus}
                          className={cx(cellClass, 'truncate disabled:text-[#94A3B8]')}
                          value={read(r, c)}
                          onChange={(e) => write(ri, c, e.target.value)}
                        />
                      )
                    }
                    return (
                      <td key={ci} onClick={focus} className={cx('border border-[#E5E7EB] p-0', selected && 'outline outline-2 -outline-offset-2 outline-[#6C2BD9]')}>
                        {cell}
                      </td>
                    )
                  })}
                  <td className="border border-[#E5E7EB]" />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <details className="mt-5">
          <summary className="cursor-pointer text-sm font-semibold text-[#1E293B]">Ringkasan brief dan tautan referensi</summary>
          <textarea
            aria-label="Ringkasan brief"
            className={cx(textareaClass, 'mt-3')}
            maxLength={20000}
            value={content}
            placeholder="Ide, kriteria karya, dan tautan referensi (Drive, Canva, contoh konten)…"
            onChange={(e) => { setContent(e.target.value); setDirty(true) }}
          />
        </details>
        <p className="mt-3 text-xs text-[#64748B]">
          Setiap baris menjadi tugas produksi setelah Simpan. Freelancer yang dipilih diberi tahu dan pengingat H-7/H-3/H-1 dijadwalkan.
          Status hanya berubah lewat alur kerja (unggah draf, review).
        </p>
      </Card>

      <Modal
        open={addingColumn}
        onClose={() => setAddingColumn(false)}
        title="Tambah kolom"
        description="Kolom baru muncul di seluruh baris content planner."
        footer={
          <div className="grid w-full grid-cols-2 gap-3">
            <Button variant="outline" onClick={() => setAddingColumn(false)}>Batal</Button>
            <Button disabled={!newColumn.name.trim() || (newColumn.type === 'SELECT' && !newColumn.options.trim())} onClick={addColumn}>Tambah Kolom</Button>
          </div>
        }
      >
        <Field label="Nama kolom">
          <input className={inputClass} maxLength={60} placeholder="Contoh: Catatan" value={newColumn.name} onChange={(e) => setNewColumn({ ...newColumn, name: e.target.value })} />
        </Field>
        <Field label="Tipe data" hint="Pilihan tipe: Teks, Tanggal, Pilihan, Tautan, Angka.">
          <select className={inputClass} value={newColumn.type} onChange={(e) => setNewColumn({ ...newColumn, type: e.target.value as PlannerColumnType })}>
            {(Object.keys(TYPE_LABEL) as PlannerColumnType[]).map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
          </select>
        </Field>
        {newColumn.type === 'SELECT' && (
          <Field label="Pilihan (pisahkan dengan koma)">
            <input className={inputClass} placeholder="Draft, Final, Posting" value={newColumn.options} onChange={(e) => setNewColumn({ ...newColumn, options: e.target.value })} />
          </Field>
        )}
      </Modal>
    </Page>
  )
}
