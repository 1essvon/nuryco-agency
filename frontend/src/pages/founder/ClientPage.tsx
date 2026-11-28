import { useEffect, useState } from 'react'
import {
  Building2,
  Plus,
  RefreshCw,
  MapPin,
  X,
  GitBranch,
} from 'lucide-react'
import {
  getClients,
  createClient,
  createBranch,
  type Client,
} from '@/services/client.service'

export default function ClientPage() {
  const [clients, setClients] = useState<Client[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showClientModal, setShowClientModal] = useState(false)
  const [showBranchModal, setShowBranchModal] = useState(false)
  const [selectedClient, setSelectedClient] = useState<Client | null>(null)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState('')

  const [clientForm, setClientForm] = useState({
    name: '',
    description: '',
  })

  const [branchForm, setBranchForm] = useState({
    name: '',
    address: '',
  })

  async function loadClients() {
    setLoading(true)
    setError('')

    try {
      const data = await getClients()
      setClients(data)
    } catch (err) {
      console.error('Load clients error:', err)
      setError('Gagal memuat data client.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadClients()
  }, [])

  async function handleCreateClient(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    setFormError('')

    try {
      await createClient({
        name: clientForm.name.trim(),
        description: clientForm.description.trim() || undefined,
      })

      setClientForm({ name: '', description: '' })
      setShowClientModal(false)
      await loadClients()
    } catch (err: any) {
      setFormError(
        err.response?.data?.message || 'Gagal membuat client.',
      )
    } finally {
      setSaving(false)
    }
  }

  async function handleCreateBranch(e: React.FormEvent) {
    e.preventDefault()

    if (!selectedClient) return

    setSaving(true)
    setFormError('')

    try {
      await createBranch(selectedClient.id, {
        name: branchForm.name.trim(),
        address: branchForm.address.trim() || undefined,
      })

      setBranchForm({ name: '', address: '' })
      setShowBranchModal(false)
      setSelectedClient(null)
      await loadClients()
    } catch (err: any) {
      setFormError(
        err.response?.data?.message || 'Gagal membuat branch.',
      )
    } finally {
      setSaving(false)
    }
  }

  function openBranchModal(client: Client) {
    setSelectedClient(client)
    setBranchForm({ name: '', address: '' })
    setFormError('')
    setShowBranchModal(true)
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#1E293B]">
            Client Management
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">
            Kelola client dan branch perusahaan.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={loadClients}
            disabled={loading}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-[#E5E7EB] bg-white px-4 text-sm font-medium text-[#475569] transition hover:bg-[#F8FAFC] disabled:opacity-50"
          >
            <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>

          <button
            onClick={() => {
              setClientForm({ name: '', description: '' })
              setFormError('')
              setShowClientModal(true)
            }}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-[#6C2BDA] px-4 text-sm font-medium text-white transition hover:bg-[#5B21B6]"
          >
            <Plus size={16} />
            Tambah Client
          </button>
        </div>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-purple-50 p-3 text-[#6C2BDA]">
              <Building2 size={22} />
            </div>
            <div>
              <p className="text-sm text-[#64748B]">Total Client</p>
              <p className="text-2xl font-bold text-[#1E293B]">
                {clients.length}
              </p>
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-5">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-blue-50 p-3 text-blue-600">
              <GitBranch size={22} />
            </div>
            <div>
              <p className="text-sm text-[#64748B]">Total Branch</p>
              <p className="text-2xl font-bold text-[#1E293B]">
                {clients.reduce(
                  (total, client) => total + client.branches.length,
                  0,
                )}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Client List */}
      {loading ? (
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-12 text-center">
          <RefreshCw className="mx-auto animate-spin text-[#6C2BDA]" />
          <p className="mt-3 text-sm text-[#64748B]">Memuat data client...</p>
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-6 text-center">
          <p className="text-sm text-red-600">{error}</p>
          <button
            onClick={loadClients}
            className="mt-3 text-sm font-medium text-red-700 underline"
          >
            Coba lagi
          </button>
        </div>
      ) : clients.length === 0 ? (
        <div className="rounded-2xl border border-[#E5E7EB] bg-white p-12 text-center">
          <Building2 size={40} className="mx-auto text-[#CBD5E1]" />
          <h3 className="mt-4 font-semibold text-[#1E293B]">
            Belum ada Client
          </h3>
          <p className="mt-1 text-sm text-[#64748B]">
            Tambahkan client pertama untuk memulai.
          </p>
          <button
            onClick={() => setShowClientModal(true)}
            className="mt-4 inline-flex items-center gap-2 rounded-xl bg-[#6C2BDA] px-4 py-2 text-sm font-medium text-white hover:bg-[#5B21B6]"
          >
            <Plus size={16} />
            Tambah Client
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          {clients.map((client) => (
            <div
              key={client.id}
              className="rounded-2xl border border-[#E5E7EB] bg-white p-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="rounded-xl bg-purple-50 p-3 text-[#6C2BDA]">
                    <Building2 size={22} />
                  </div>
                  <div>
                    <h3 className="font-semibold text-[#1E293B]">
                      {client.name || 'Client tanpa nama'}
                    </h3>
                    <p className="mt-1 text-sm text-[#64748B]">
                      {client.description || 'Tidak ada deskripsi'}
                    </p>
                  </div>
                </div>

                <span className="rounded-full bg-purple-50 px-3 py-1 text-xs font-medium text-[#6C2BDA]">
                  {client.branches.length} Branch
                </span>
              </div>

              <div className="mt-5 border-t border-[#F1F5F9] pt-4">
                <div className="mb-3 flex items-center justify-between">
                  <h4 className="text-sm font-semibold text-[#334155]">
                    Daftar Branch
                  </h4>
                  <button
                    onClick={() => openBranchModal(client)}
                    className="inline-flex items-center gap-1 text-sm font-medium text-[#6C2BDA] hover:text-[#5B21B6]"
                  >
                    <Plus size={15} />
                    Tambah Branch
                  </button>
                </div>

                {client.branches.length === 0 ? (
                  <p className="rounded-xl bg-[#F8FAFC] px-4 py-3 text-sm text-[#94A3B8]">
                    Belum ada branch.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {client.branches.map((branch) => (
                      <div
                        key={branch.id}
                        className="flex items-start gap-3 rounded-xl bg-[#F8FAFC] p-3"
                      >
                        <GitBranch
                          size={16}
                          className="mt-0.5 text-[#6C2BDA]"
                        />
                        <div>
                          <p className="text-sm font-medium text-[#334155]">
                            {branch.name}
                          </p>
                          {branch.address && (
                            <p className="mt-1 flex items-center gap-1 text-xs text-[#64748B]">
                              <MapPin size={12} />
                              {branch.address}
                            </p>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create Client Modal */}
      {showClientModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-lg font-bold text-[#1E293B]">
                Tambah Client
              </h2>
              <button
                onClick={() => setShowClientModal(false)}
                className="rounded-lg p-2 text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateClient} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#475569]">
                  Nama Client *
                </label>
                <input
                  required
                  autoFocus
                  value={clientForm.name}
                  onChange={(e) =>
                    setClientForm({ ...clientForm, name: e.target.value })
                  }
                  placeholder="Masukkan nama client"
                  className="h-11 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm outline-none focus:border-[#8B5CF6]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#475569]">
                  Deskripsi
                </label>
                <textarea
                  value={clientForm.description}
                  onChange={(e) =>
                    setClientForm({
                      ...clientForm,
                      description: e.target.value,
                    })
                  }
                  placeholder="Deskripsi client (opsional)"
                  rows={3}
                  className="w-full rounded-xl border border-[#E5E7EB] p-3 text-sm outline-none focus:border-[#8B5CF6]"
                />
              </div>

              {formError && (
                <p className="rounded-xl bg-red-50 p-3 text-sm text-red-600">
                  {formError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowClientModal(false)}
                  className="rounded-xl border border-[#E5E7EB] px-4 py-2.5 text-sm font-medium text-[#475569] hover:bg-[#F8FAFC]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#6C2BDA] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#5B21B6] disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Client'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create Branch Modal */}
      {showBranchModal && selectedClient && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="text-lg font-bold text-[#1E293B]">
                  Tambah Branch
                </h2>
                <p className="mt-1 text-sm text-[#64748B]">
                  Client: {selectedClient.name || 'Client tanpa nama'}
                </p>
              </div>
              <button
                onClick={() => setShowBranchModal(false)}
                className="rounded-lg p-2 text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleCreateBranch} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#475569]">
                  Nama Branch *
                </label>
                <input
                  required
                  autoFocus
                  value={branchForm.name}
                  onChange={(e) =>
                    setBranchForm({ ...branchForm, name: e.target.value })
                  }
                  placeholder="Contoh: Jakarta"
                  className="h-11 w-full rounded-xl border border-[#E5E7EB] px-3 text-sm outline-none focus:border-[#8B5CF6]"
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-medium text-[#475569]">
                  Alamat
                </label>
                <textarea
                  value={branchForm.address}
                  onChange={(e) =>
                    setBranchForm({ ...branchForm, address: e.target.value })
                  }
                  placeholder="Alamat branch (opsional)"
                  rows={3}
                  className="w-full rounded-xl border border-[#E5E7EB] p-3 text-sm outline-none focus:border-[#8B5CF6]"
                />
              </div>

              {formError && (
                <p className="rounded-xl bg-red-50 p-3 text-sm text-red-600">
                  {formError}
                </p>
              )}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowBranchModal(false)}
                  className="rounded-xl border border-[#E5E7EB] px-4 py-2.5 text-sm font-medium text-[#475569] hover:bg-[#F8FAFC]"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#6C2BDA] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#5B21B6] disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Branch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
