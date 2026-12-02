# Revisi yang perlu dipindahkan ke dokumen UML

Daftar perubahan agar dokumen UML (Use Case, Scenario, Class Diagram,
Sequence Diagram) sesuai dengan implementasi dan desain Figma Hi-Fi v2.
Setiap butir menyebut bagian UML yang diubah dan alasannya.

## 1. Enumerasi

### StatusTugas
| UML sekarang | Revisi | Alasan |
|---|---|---|
| `TO_DO, IN_PROGRESS, REVIEW, DONE` | `TODO, IN_PROGRESS, REVIEW, REVISION, COMPLETED` | Keputusan konflik 1. `REVISION` ("Perlu revisi") dibutuhkan Figma (filter FR-02d, chip Kanban). Di Kanban 4 kolom, `REVISION` ditampilkan pada kolom "Sedang Dikerjakan". Ganti nama `TO_DO→TODO`, `DONE→COMPLETED`. |

Catat aturan transisi pada deskripsi `Tugas.ubahStatus()`:
`TODO ↔ IN_PROGRESS`, `REVISION → IN_PROGRESS` boleh manual;
`→ REVIEW` hanya lewat unggah draf (UC-13); `→ COMPLETED` hanya lewat approve
(UC-14); `→ REVISION` hanya lewat Minta Revisi (UC-15).

### JenisNotifikasi
| UML sekarang | Revisi (nama di kode) |
|---|---|
| `TUGAS_BARU` | `TASK_ASSIGNED` |
| `H_7, H_3, H_1` | `H_7, H_3, H_1` (tetap) |
| `BERISIKO_TELAT` | `AT_RISK` |
| `BUTUH_BANTUAN` | `HELP_REQUEST` |
| `TAKEOVER` | `TAKEOVER` |
| `ESKALASI_REVISI` | `REVISION_ESCALATION` |
| — (baru) | `NO_UPDATE` (tanpa pembaruan), `DRAFT_SUBMITTED` (draf baru), `TASK_DONE` (draf disetujui), `REVISION_REQUESTED` (revisi diminta), `POST_LATE` (posting terlambat) |

Tambahkan enumerasi baru (tipe atribut): `Spesialisasi {WRITER, DESIGNER, EDITOR}`,
`JenisKonten {SCRIPT, DESIGN, VIDEO, PHOTO}`, `KategoriAset {BRAND, REFERENCE,
TEMPLATE, PHOTO, FOOTAGE}`, `KategoriBantuan {TIME, MATERIAL, BRIEF_UNCLEAR, OTHER}`,
`JenisEskalasi {HELP_REQUEST, AT_RISK, NO_UPDATE, REVISION_EXCESS}`.

## 2. Kelas

### User
- `username` dihapus; login memakai `email` (keputusan 6). Perbarui UC-01
  scenario ("nama pengguna" → "email"), SD-01, dan Alternate 2 UC-02 ("nama
  pengguna sudah dipakai" → "email sudah dipakai").
- `noWA` → `phone` (opsional). `statusAktif` → `isActive`.
- Tambah `failedLoginAttempts : int` dan `lockedUntil : datetime` (penguncian
  5 kali gagal, UC-01) serta `tokenVersion : int` (sesi dibatalkan saat logout,
  ganti password, nonaktif, atau ganti peran).
- `login(username, password)` → `login(email, password)`.

### Freelancer
- `spesialisasi : String` → `specialization : Spesialisasi`.
- `tarifPerKarya : double` **tetap** (di kode `ratePerWork`, opsional,
  diatur Founder di Pengaturan › Pengguna). Desain Rekap Gaji (MH-16/FH-15)
  memakai satu tarif per freelancer. Perbarui deskripsi UC-19: "karya selesai
  × tarif per karya freelancer".

### ProyekCabang
- `namaKlien` dan `lokasi` dimodelkan sebagai kelas `Klien` dan `Cabang`
  (sudah ada di implementasi: Client 1..* Branch, Project → Client, Branch?).
- Tambah `archivedAt : datetime`. Aturan UC-03: nama unik per klien; arsip
  ditolak bila masih ada tugas belum Selesai.

### Brief
- Atribut `ide, formatKonten, kriteria, tautanLampiran` di implementasi
  digabung menjadi `title` + `content` (teks bebas). Perbarui atau catat bahwa
  struktur detail ada di isi brief.
- Relasi Brief → Tugas 0..1 ke 0..* **sudah sesuai** (`Task.briefId`
  opsional, keputusan 7).
- Tambah `kolomPlanner` (definisi kolom tambahan Content Planner: nama, tipe
  Teks/Tanggal/Pilihan/Tautan/Angka). Metode baru `simpanPlanner()` membuat /
  memperbarui Tugas dari baris planner. `content` (ringkasan) opsional.

### Tugas
- `jumlahRevisi` → `revisionCount`; `statusUpdatedAt` tetap.
- Tambah `platform` dan `format` (kolom Platform/Jenis di Content Planner)
  serta `plannerValues` (nilai kolom tambahan planner).
- `butuhBantuan, alasanBantuan` **diganti** kelas `PermintaanBantuan`
  (kategori, keterangan wajib, status OPEN/RESOLVED/CANCELLED) supaya bisa
  dicabut dengan riwayat tetap (UC-11).
- Tambah `contentType : JenisKonten`, `priority`, `scheduledPostAt` dan
  `postedAt` (konsep **posting** dari Figma: Jadwal Posting, posting
  terlambat), `atRiskAt` (kartu merah H-1), `takenOverAt`.
- Relasi "Penanggung jawab" dan "Freelancer asal" (0..1) diganti
  `PenugasanTugas` banyak-ke-banyak (status ACTIVE/REMOVED/TAKEN_OVER).
  UI menampilkan penanggung jawab utama (keputusan 9).
- `cekRisikoTelat()`: berisiko = belum Selesai, belum mengirim draf, dan sisa
  waktu ≤ ambang kritis (default 1 hari, dapat diatur di Aturan Sistem).

### DrafKarya → Submission
- Ganti nama `DrafKarya` menjadi `Submission`: `tautan → fileUrl`,
  `catatan → notes`, `waktuUnggah → submittedAt`; tambah `status
  {PENDING, APPROVED, REJECTED, SUPERSEDED}`, `submittedBy`, `reviewedBy`,
  `reviewedAt` (UC-14: catat pemeriksa dan waktu).
- Multiplicity Tugas → Submission tetap komposisi 1..1 ke 0..*.

### Revisi
- Relasi Revisi dipindah dari **Tugas** ke **Submission** (catatan revisi
  menempel pada draf yang ditolak): Submission 1..1 → Revisi 0..*.
- `revisiKe` tidak disimpan per revisi; hitungan ada di
  `Tugas.revisionCount`. `waktuRevisi → createdAt`, tambah `reviewer`.

### RiwayatStatus
- Tetap; tambah `changedBy : User` (oleh) dan `note`. Ditulis pada setiap
  perubahan status (manual, unggah draf, approve, revisi).

### RiwayatPengalihan → Takeover
- Ganti nama menjadi `Takeover`; tambah `dari` (`fromUser`), `ke`
  (`targetUser`), `oleh` (`requestedBy`), `status`.

### Notifikasi
- Tambah relasi opsional ke `Tugas` (`taskId`) — sudah ada di UML; nama
  atribut di kode: `type, title, message, isRead, createdAt`.
- Tambah kelas `JadwalNotifikasi` (`ScheduledNotification`: type, sendAt,
  status PENDING/SENT/CANCELLED) untuk "menjadwalkan", "menghitung ulang",
  dan "membatalkan" notifikasi H-7/H-3/H-1 (UC-10).

### Aset
- `kategori` → `KategoriAset` (Brand/Referensi/Template dari Figma + Foto/
  Footage dari UML). `tautanAtauPath → fileUrl`, tambah `takenAt` (tanggal
  pengambilan), relasi Proyek **0..1** (aset umum tanpa proyek, mis. panduan
  brand) dan Cabang 0..1.
- Kelas baru `LogUnduhAset` (aset, user, waktu) untuk UC-17.

### LaporanProgress, RekapKinerja
- `LaporanProgress` dihitung saat diminta (tidak disimpan); tambahkan atribut
  turunan: tepatWaktu, terlambat, postingTerlambat, rataRataRevisi,
  perJenisKonten, perCabang.
- `RekapKinerja` → `PayrollRecap` (periode bulanan `YYYY-MM` unik, total,
  disusun oleh, waktu simpan) dengan item per freelancer (`PayrollRecapItem`:
  jumlahKarya, tepatWaktu, rataRataRevisi, tarif, honorDasar, penyesuaian +
  catatan, total). Rekap disimpan oleh Manajemen dan bersifat final; Founder
  hanya melihat dan mengunduh.

### Kelas baru lain
- `KomentarTugas` (Figma FH-04b): isi, penulis, waktu; Tugas 1..1 → 0..*.
- `Eskalasi` (Figma FH-12): jenis, status OPEN/HANDLED/DISMISSED, catatan,
  ditangani oleh/waktu; Tugas 1..1 → 0..*, PermintaanBantuan 0..1.
- `AturanSistem` (Figma FH-16): toggle H-7, H-3, eskalasi H-1, deteksi tanpa
  pembaruan, peringatan posting terlambat, ringkasan email harian; ambang
  mendekati/kritis/tanpa pembaruan (hari).

## 3. Matriks aktor (Use Case)

| UC | Perubahan |
|---|---|
| UC-02 | Hanya Founder (sudah). Tambahkan: menonaktifkan akun bertugas aktif menampilkan peringatan + tawaran takeover. |
| UC-16 Kelola Bank Aset | **Founder ✓** (Figma: Founder punya menu Aset dan boleh menambah, keputusan 4). |
| Baru: Melihat Laporan Saya | Freelancer (FR-09). |
| Baru: Melihat Riwayat Tugas | Freelancer (FR-10). |
| Baru: Mengomentari Tugas | Semua peran (Freelancer: tugas sendiri). |
| Baru: Menangani Eskalasi | Founder, Manajemen (Tangani/Abaikan, termasuk Revisi berlebih). |
| Baru: Mengatur Aturan Sistem | Founder. |
| Baru: Menandai Posting | Founder, Manajemen. |

## 4. Scenario & sequence diagram

- **UC-01 / SD-01:** "nama pengguna" → "email"; alternate akun nonaktif
  hanya ditampilkan setelah password benar; pesan penguncian menyebut
  "hubungi Founder".
- **UC-05 / SD-02:** pesan `TUGAS_BARU` → `TASK_ASSIGNED`; tambahkan jenis
  konten, jadwal posting, dan brief opsional.
- **UC-01:** alternate "lupa kata sandi": Founder membuat kata sandi
  sementara (Kelola Akses Pengguna), sesi lama berakhir, kunci login dibuka.
- **UC-04:** main flow Content Planner (buka brief → isi baris → Simpan →
  tugas terbentuk) dan Tambah Kolom.
- **UC-09:** tambahkan alternate "tugas sudah dialihkan → perubahan ditolak"
  dan "Menunggu Review tanpa draf → diingatkan unggah draf".
- **UC-10:** penjadwal berjalan via cron harian; definisi "H-1 tanpa
  pembaruan" = belum mengirim draf (lihat ALIGNMENT_NOTES N2).
- **UC-13 / SD-03:** `DrafKarya` → `Submission`; tautan wajib HTTPS
  Canva/CapCut/Google Drive.
- **UC-12:** pre-condition tetap (berisiko / butuh bantuan; juga tanpa
  pembaruan dan revisi berlebih). Tambahkan pengecualian: saat akun
  dinonaktifkan (UC-02) semua tugas aktifnya boleh dialihkan.
- **UC-14:** approve juga menutup draf lain yang menunggu (SUPERSEDED);
  Antrean Review menampilkan versi draf dan riwayat keputusan.
- **UC-15:** `Revisi` terhubung ke `Submission`; > 4 revisi membuat eskalasi
  Revisi berlebih dan notifikasi `REVISION_ESCALATION` ke Founder.
- **UC-19 / SD-05:** tarif per karya freelancer, penyesuaian (bonus/potongan)
  wajib bercatatan oleh Manajemen, peringatan bila tarif belum diatur
  (Simpan nonaktif), satu rekap final per bulan, unduh setelah disimpan.
