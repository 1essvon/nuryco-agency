# Alignment Notes — UML × Figma × Kode

Sumber: dokumen UML tugas RPL (UC-01..UC-19) dan Figma "Nuryco – Founder,
Manajer, Freelancer", halaman **Hi-Fi v2 (Iterasi)** (fileKey
`umxlFxSguZ7QCDx9lIpMO2`). Figma = acuan tampilan/alur/label; UML = acuan
aturan bisnis dan hak akses. Konflik diselesaikan dengan tabel di bagian
"Keputusan konflik".

Status: **selesai** = backend + UI + tes; **sebagian** = ada bagian yang
ditunda (lihat kolom catatan); **ditunda** = belum dikerjakan.

## Status per use case

| UC | Fitur | Status | Layar Figma | Endpoint | Tes | Catatan |
|---|---|---|---|---|---|---|
| 01 | Login | selesai | FH-01 (3 varian = state input kosong/ketik/terisi), MH-01, FR-01 | `POST /api/auth/login`, `POST /api/users/:id/reset-password` | `audit-fixes.test.ts`, `auth.test.ts`, `login-rate-limit.test.ts`, `planner-and-profile.test.ts` | Email + password (keputusan 6). 5 gagal → terkunci 15 menit di DB; halaman login menampilkan pesan kunci (429) dan akun nonaktif (403) dari server. "Lupa kata sandi?" menjelaskan reset oleh Founder (Pengguna › Reset kata sandi: kata sandi sementara, sesi diakhiri, kunci dibuka). |
| 02 | Kelola Akses Pengguna | selesai | FH-15 | `GET/POST /api/users`, `PUT /api/users/:id`, `PATCH /api/users/:id/status`, `POST /api/users/:id/unlock` | `access-control.test.ts` | Hanya Founder. Nonaktifkan akun bertugas aktif → 409 `HAS_ACTIVE_TASKS` + daftar tugas; UI menawarkan alih ke Founder/Manajer (`takeoverToUserId`) atau konfirmasi. Kolom "Cabang" diturunkan dari proyek tugas aktif. |
| 03 | Kelola Proyek Cabang | selesai | FH-07, MH-07 | `POST/PUT /api/projects`, `POST /api/projects/:id/archive` | `use-cases.test.ts` | Halaman FH-07: kartu proyek (konten, freelancer, avatar, progres), ubah/arsip (aturan server ditampilkan), tambah proyek, filter cabang + "Diambil alih Founder", daftar arsip, tabel semua konten. Nama duplikat per klien ditolak; arsip ditolak bila ada tugas belum selesai. Klien & cabang dikelola di halaman Klien (tanpa desain Figma, memakai kit). |
| 04 | Kelola Brief | selesai | FH-10, FH-10b–g, MH-10, FR-08 | `GET/POST/PUT/DELETE /api/briefs`, `GET/PUT /api/briefs/:id/planner`, `GET /api/freelancer-portal/briefs` | `planner-and-profile.test.ts` | Kartu brief + tab Semua/Aktif/Arsip, Tambah/Hapus brief. **Content Planner**: spreadsheet (sel aktif, formula bar, Tambah Baris, Tambah Kolom Teks/Tanggal/Pilihan/Tautan/Angka, Simpan); setiap baris = tugas brief (keputusan 7). Freelancer hanya baca (FR-08). |
| 05 | Assign Task | selesai | FH-10c (planner), Daftar Tugas | `POST/PUT /api/tasks`, `PUT /api/briefs/:id/planner` | `use-cases.test.ts`, `planner-and-profile.test.ts` | Lewat Content Planner atau Daftar Tugas (form: jenis konten, platform, format, brief, jadwal posting). Tenggat < hari ini ditolak (dicek hanya bila berubah); freelancer nonaktif tidak muncul; jadwal UC-10; `TASK_ASSIGNED`. |
| 06 | Kanban | selesai | FH-03(b,c,d), MH-03 | `GET /api/monitoring/tasks` | `use-cases.test.ts` | 4 kolom; `REVISION` tampil di "Sedang Dikerjakan" + chip "Perlu revisi" (keputusan 1). Filter cabang, proyek, penanggung jawab, status, `flag` (atRisk/noUpdate/help/takenOver/revision/revisionExcess). Kartu merah bila berisiko. Penanggung jawab utama ditampilkan (keputusan 9). |
| 07 | Dasbor Status Proyek | selesai | FH-02, MH-02 | `GET /api/dashboard/summary` (`taskSummary`) | — | Angka berisiko/butuh bantuan/tanpa pembaruan/kolom membuka Kanban terfilter. |
| 08 | Kalender Tenggat | selesai | FH-05, MH-05, FR-06 | `GET /api/calendar` | `use-cases.test.ts` | Warna aman/mendekati/kritis/terlambat; jadwal posting; filter proyek; Freelancer hanya miliknya. |
| 09 | Update Status Tugas | selesai | FR-03, FR-03f/g | `PATCH /api/freelancer-portal/tasks/:id/status`, `PUT /api/tasks/:id` | `use-cases.test.ts`, `audit-fixes.test.ts` | Selesai hanya via approve; Menunggu Review hanya via unggah draf (`DRAFT_REQUIRED`); tugas dialihkan ditolak. |
| 10 | Notifikasi H-7/H-3/H-1 | selesai | FH-06, MH-06, FR-07, FH-16 | `GET /api/notifications`, `PATCH /:id/read`, `POST /read-all`, `GET /api/cron/deadline-notifications` | `use-cases.test.ts` | Dijadwalkan saat assign, dihitung ulang, dibatalkan saat selesai/dialihkan; H-1 tanpa draf → kartu merah + `AT_RISK`; idempoten; Vercel Cron harian. Notifikasi tugas tampil di Riwayat Aktivitas detail tugas ("tercatat pada riwayat tugas"). |
| 11 | Butuh Bantuan | selesai | FR-04/05 modal, FH-12 | `POST /api/freelancer-portal/tasks/:id/help`, `DELETE /api/freelancer-portal/help/:id`, `GET /api/freelancer-portal/help` | `use-cases.test.ts` | Kategori waktu/bahan/brief/lainnya + keterangan wajib. Cabut → `CANCELLED`, riwayat tetap. |
| 12 | Takeover | selesai | FH-04 modal, FH-03b/c, MH-04h, FR-03b/c | `POST /api/tasks/:id/takeover`, `GET /api/staff` | `use-cases.test.ts` | Pre-condition UML: hanya tugas berisiko telat / tanpa pembaruan / revisi berlebih / butuh bantuan (`NOT_IN_TROUBLE` bila tidak). Modal menampilkan penanggung jawab saat ini, tenggat, alasan kendala; target Manajer/Founder; log + notifikasi; freelancer lama hanya baca. Penonaktifan akun (UC-02) tetap boleh mengalihkan semua tugas aktif. |
| 13 | Unggah Draf | selesai | FR-04 (terkunci), FR-05 (siap) | `POST /api/freelancer-portal/tasks/:id/submissions` | `use-cases.test.ts`, `workflows.test.ts` | Hanya HTTPS Canva/CapCut/Google Drive/Docs. Status → Menunggu Review + `DRAFT_SUBMITTED`. Figma menggambar unggah berkas; mengikuti UML (tautan), lihat konflik baru N1. Pemeriksaan "tautan bisa dibuka" tidak dilakukan server-side (risiko SSRF); UI mengingatkan akses "siapa saja dengan link". |
| 14 | Review/QC | selesai | FH-04, FH-11 | `PUT /api/reviews/:id/approve`, `GET /api/reviews/queue` | `workflows.test.ts`, `audit-fixes.test.ts`, `planner-and-profile.test.ts` | Antrean Review FH-11 (menunggu review, dalam revisi, disetujui minggu ini, versi draf, riwayat keputusan). Approve → Selesai, catat pemeriksa/waktu, `TASK_DONE`, draf lain `SUPERSEDED`. |
| 15 | Catatan Revisi | selesai | FH-04 modal, FH-12 | `PUT /api/reviews/:id/reject` | `use-cases.test.ts`, `workflows.test.ts` | Catatan wajib; `revisionCount + 1`; status `REVISION`. > 4 revisi → eskalasi `REVISION_EXCESS` + notifikasi `REVISION_ESCALATION` ke Founder (keputusan 3). |
| 16 | Bank Aset | selesai | FH-14, MH-15, FR-12 | `GET/POST /api/assets`, `DELETE /api/assets/:id?confirm=true` | `use-cases.test.ts` | Founder boleh tambah (keputusan 4). Kategori Brand/Referensi/Template (+Foto/Footage). Duplikat → 409 `DUPLICATE_ASSET` lalu konfirmasi. Hapus butuh konfirmasi. Aset umum (tanpa proyek) terlihat semua peran. |
| 17 | Unduh Aset | selesai | FH-14 "Buka" | `POST /api/assets/:id/download`, `GET /api/assets/:id/downloads` | `use-cases.test.ts` | Freelancer hanya aset umum + proyek yang ditugaskan. `AssetDownloadLog`. |
| 18 | Laporan Progress | selesai | FH-13(a..d), MH-14(a..d) | `GET /api/reports/progress`, `GET /api/reports/progress.csv` | `use-cases.test.ts` | Periode + cabang; total, selesai, tepat waktu, terlambat, posting terlambat, rata-rata revisi, per jenis konten & per cabang; drill-down; unduh CSV dan **PDF** ("Unduh PDF" = cetak browser dengan gaya cetak yang menyembunyikan navigasi). |
| 19 | Rekap Gaji & Kinerja | selesai | FH-15, FH-15a (Founder, hanya lihat); MH-16, MH-16a–e (Manajer) — desain dari arsip `akses_founder` / `akses_manajer` | `GET /api/payroll?period=YYYY-MM`, `POST /api/payroll` (Manajer), `GET /api/payroll/freelancers/:id`, `GET /api/payroll/export.csv` | `use-cases.test.ts` | Honor dasar = karya selesai (submission APPROVED di bulan itu) × **tarif per karya freelancer** (`User.ratePerWork`, diatur Founder di Pengaturan › Pengguna). Penyesuaian bonus/potongan + catatan wajib, hanya Manajer, sebelum disimpan. Satu rekap per bulan, final setelah disimpan; Unduh Rekap (CSV) hanya setelah tersimpan. Tarif belum diatur → banner, honor "—", Simpan nonaktif. Tab "Laporan Progres \| Rekap Gaji dan Kinerja". |

Tambahan dari Figma (keputusan 5): **Laporan Saya** (FR-09, `GET /api/freelancer-portal/report`),
**Riwayat Tugas** (FR-10, `GET /api/freelancer-portal/history`), **Komentar tugas**
(FH-04b, `GET/POST /api/tasks/:id/comments`), **Ringkasan email harian** (toggle
tersimpan, pengiriman: TODO), **Panduan pertama kali** (02a, disimpan per browser),
**Aturan Sistem** (FH-16, `GET/PUT /api/settings`), **Eskalasi** (FH-12,
`GET/PATCH /api/escalations`), **posting** (`PATCH /api/tasks/:id/posted`).

## Keputusan konflik (dari brief, diikuti)

| # | Konflik | Keputusan |
|---|---|---|
| 1 | Status tugas | Tetap 5 status (`TODO, IN_PROGRESS, REVIEW, REVISION, COMPLETED`). Kanban 4 kolom; `REVISION` di "Sedang Dikerjakan" + "Perlu revisi". UML diperbarui. |
| 2 | Notifikasi tenggat | H-7, H-3, H-1 (UML). Aturan Sistem punya toggle H-7 tambahan dan ambang yang dapat dikonfigurasi. |
| 3 | Eskalasi | Halaman Figma dipertahankan + jenis keempat "Revisi berlebih" (> 4 revisi) dengan Tangani/Abaikan. |
| 4 | Aset untuk Founder | Ikuti Figma: Founder punya menu Aset dan boleh tambah. |
| 5 | Laporan Saya, Riwayat, Komentar, Content Planner, Email harian | Ikuti Figma. Email harian: toggle saja (TODO kirim). Content Planner: **ditunda**. |
| 6 | Login | Email + password. |
| 7 | Brief ↔ Tugas | `Task.briefId` opsional. |
| 8 | UC-19 tanpa Figma | Awalnya dibuat bergaya FH-13; **kemudian desain FH-15/MH-16 diberikan dan halaman dibangun ulang mengikutinya**. Tarif dipindah dari per jenis konten ke per freelancer (sesuai desain dan `Freelancer.tarifPerKarya` di UML). |
| 9 | Banyak penanggung jawab | `TaskAssignment` banyak-ke-banyak; UI menampilkan penanggung jawab utama (assignment aktif paling awal). |

## Konflik/ambiguitas baru (diputuskan sendiri)

| # | Temuan | Keputusan |
|---|---|---|
| N1 | FR-05 menggambar drag-and-drop berkas (MP4/MOV, 200 MB); UML UC-13 menyebut tautan Canva/CapCut/Drive dan backend tidak punya penyimpanan berkas. | Aturan bisnis → UML: input tautan wajib, area dropzone diganti petunjuk tautan dengan gaya yang sama. Perlu keputusan bila unggah berkas memang diinginkan (butuh object storage). |
| N2 | "H-1 tanpa pembaruan" tidak didefinisikan presisi. | Tugas belum Selesai dan **belum mengirim draf** (status TODO/IN_PROGRESS/REVISION) saat sisa waktu ≤ ambang kritis (default 1 hari). |
| N3 | "Tanpa pembaruan" (deteksi) | `statusUpdatedAt` lebih lama dari `noUpdateDays` (default 3), status bukan REVIEW/COMPLETED. Komentar tidak dihitung sebagai pembaruan. |
| N4 | Approve pada tugas multi-penanggung jawab | Submission PENDING lain → `SUPERSEDED` (bukan REJECTED, karena tidak menerima catatan revisi). |
| N5 | Kredit karya pada UC-19 | Satu karya = satu submission APPROVED, dikreditkan ke pengirimnya; tanggal = `reviewedAt`. Data lama tanpa `reviewedAt` tidak terhitung. |
| N6 | Laporan: periode | Tugas dengan tenggat di periode (tugas tanpa tenggat: tanggal dibuat). |
| N7 | Halaman lama Manajemen Project/Client/Task/Freelancer | Dipertahankan sebagai halaman bantuan: Proyek, Klien, Daftar Tugas di submenu "Konten dan Brief"/"Proyek Cabang" (form assign masih di sana). "Manajemen Freelancer" digantikan **Pengguna** (route `/freelancers` hanya Founder, tidak di menu). Halaman pemantauan daftar lama dan header berangka statis dihapus. |
| N8 | Notifikasi Founder | Figma Founder tidak punya menu Notifikasi; diakses lewat ikon lonceng (semua peran). Manajer punya menu Notifikasi (MH). |
| N9 | Kalender | Dibuat sebagai grid bulan sendiri (bukan FullCalendar) agar sesuai gaya kartu Figma. |
| N11 | UC-19 desain: siapa menyimpan | Desain: "Penyesuaian diinput oleh Manajer" dan Founder "hanya lihat" → `POST /api/payroll` hanya MANAGEMENT; Founder hanya melihat dan mengunduh. Tarif diatur Founder (banner MH-16d). |
| N12 | UC-19 penyesuaian sebelum disimpan | Disimpan di sisi klien (dibagi antara tabel dan halaman detail) sampai "Simpan Rekap"; tidak ada draf di server. |
| N13 | Takeover pre-condition vs penonaktifan akun | Endpoint takeover menegakkan pre-condition UC-12; alur penonaktifan akun (UC-02) mengalihkan semua tugas aktif tanpa pre-condition karena pemegangnya akan nonaktif. |
| N14 | Content Planner: kolom tetap ↔ data tugas | Tanggal = tenggat produksi, Platform/Jenis = `platform`/`format`, Judul = judul tugas, Arahan = deskripsi, Freelancer = penanggung jawab utama, Status = status tugas (hanya baca). Kolom tambahan disimpan di brief, nilainya per tugas. Baris tugas Selesai/diambil alih tidak mengubah penanggung jawab. Menghapus baris tidak disediakan (Figma tidak menggambarkannya); hapus tugas lewat Daftar Tugas. |
| N15 | Tambah brief | Figma hanya meminta nama; proyek cabang juga dipilih karena brief milik satu proyek (UML ProyekCabang 1..1 Brief). |
| N16 | Unduh PDF | Memakai cetak browser (simpan sebagai PDF), tanpa generator PDF di server. |
| N10 | Panduan 02a | Status "sudah dilihat" disimpan di `localStorage` per pengguna (kolom `User.onboardedAt` sudah ada untuk versi server). |

## Perbandingan visual dengan Figma (layar kunci)

Dirender dengan Playwright (1440×1024, API di-mock) dan dibandingkan dengan
screenshot Figma: FH-01, FH-02, FH-03 (+dropdown cabang), FH-04 (+modal
takeover), FH-05, FH-06, FH-07, FH-10, FH-10c, FH-11, FH-12, FH-13, FH-14,
FH-15 (Pengguna & Rekap), FH-16, FH-17, MH-16a–e, FR-02, FR-05. Selisih yang
masih ada:

- **Semua layar:** avatar berupa inisial dan ikon dari lucide; foto/ilustrasi
  dan ikon kustom Figma tidak dapat diunduh dari lingkungan ini (proxy
  memblokir figma.com). "Ubah Foto" di Profil tidak dibuat (tidak ada
  penyimpanan berkas).
- **FH-03 Kanban:** filter tambahan Proyek dan Penanggung jawab (UC-06).
- **FH-04 Detail Tugas:** pratinjau draf berupa panel + "Buka draft" (tautan
  eksternal), bukan pemutar video.
- **FH-10c Planner:** kolom Tanggal memakai input tanggal bawaan browser
  (format mengikuti locale browser).
- **FH-13 Laporan:** tabel "Ringkasan per Cabang" (Figma: "Ringkasan
  Mingguan").
- **FR-05 Upload:** lihat N1.
- **Login:** label "Email" (Figma: "Nama pengguna"), keputusan 6.

## Belum dikerjakan / perlu dicek manusia

1. Pengiriman email ringkasan harian (toggle tersimpan, pengiriman: TODO).
2. Migrasi `20261201090000_*` dan `20261201100000_*` belum dijalankan ke DB
   mana pun; cek duplikat nama proyek sebelum menerapkan (lihat komentar di
   migrasi). Seed demo diperbarui tetapi belum dijalankan (tidak ada DB lokal
   di lingkungan ini).
3. UC-19: rekap tersimpan bersifat final (tidak ada "buka kembali").
4. Jadwal Vercel Cron harian (plan Hobby); H-1 lebih presisi bila per jam.
5. Unggah berkas draf (FR-05 menggambar dropzone) butuh keputusan + object
   storage (N1).
