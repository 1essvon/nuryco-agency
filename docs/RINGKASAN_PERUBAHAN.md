# Ringkasan Perubahan — Sebelum vs Sesudah

Perbandingan kondisi repo **sebelum** (`c344b01`, "fix: point frontend login
to production API") dan **sesudah** (9 commit di branch
`claude/jolly-dijkstra-rr0lph`). Detail per use case ada di
`ALIGNMENT_NOTES.md`; perubahan yang perlu dipindah ke dokumen UML ada di
`UML_REVISIONS.md`.

## Angka

| | Sebelum | Sesudah |
|---|---|---|
| File berubah | — | 145 (83 baru, 9 dihapus) |
| Baris | — | +11.707 / −7.333 |
| Grup route API (`/api/...`) | 11 | 21 |
| Endpoint | 34 | 79 |
| Model database (Prisma) | 16 | 24 |
| Halaman frontend | 10 | 25 |
| Tes backend | 36 | 72 |
| Tes frontend | 3 | 5 |
| Build, lint | lulus | lulus |

## Daftar commit

| Commit | Isi |
|---|---|
| `23701e9` | Fase 0 — perbaikan audit |
| `27ecbcd` | Fase 1 — skema dan hak akses |
| `d28fe9f` | Fase 2 — backend UC-03..UC-19 |
| `abcf712` | Fase 3 — frontend sesuai Figma |
| `192181f` | Fase 4 — dokumentasi |
| `caf4449` | Rekap Gaji dibangun ulang dari desain FH-15 / MH-16 |
| `0fabdd2` | Audit batch A — bug login, Daftar Tugas, seed |
| `ee077b3` | Audit batch B — layar Figma yang tersisa |
| `14e8237` | Audit batch C+D — gap UML dan polesan visual |

## 1. Perbaikan bug dan keamanan

| Area | Sebelum | Sesudah |
|---|---|---|
| URL API frontend | Ditulis permanen ke `nurycoagency.vercel.app` | Dari `VITE_API_URL`; build production tanpa variabel ini gagal dengan pesan jelas |
| Ubah status tugas | `PUT /tasks/:id` bisa set status apa pun, termasuk Selesai | Hanya transisi sah (Belum↔Sedang, Revisi→Sedang); Selesai hanya lewat approve, Menunggu Review hanya lewat unggah draf |
| Cek hak akses | 3 query user per request, `checkManager`/`checkFreelancer` duplikat | User dimuat sekali per request, helper duplikat dihapus |
| Batas login | Penghitung di memori (tidak berlaku antar instance serverless), tanpa penguncian akun | 5 gagal → akun dikunci 15 menit, disimpan di database; pesan "hubungi Founder" tampil di halaman login |
| Login akun nonaktif | Pesan umum "email atau password salah" | Setelah password benar: "Akun Anda nonaktif. Hubungi Founder" |
| Approve tugas multi-penanggung jawab | Draf lain tetap PENDING | Draf lain ditutup sebagai `SUPERSEDED` |
| Halaman `/freelancers` | Tombol aktif/nonaktif gagal (PATCH tanpa body) | Dihapus, diarahkan ke Pengguna |
| Header dasbor | Angka "2 Berisiko / 1 Butuh Bantuan / 3 Tanpa Pembaruan" ditulis permanen | Angka nyata dari server, bisa diklik ke Kanban terfilter |
| Seed demo | 3 error tipe, field baru kosong | Error diperbaiki, field baru terisi (belum dijalankan) |
| Lupa kata sandi | Teks mati | Penjelasan + Founder bisa membuat kata sandi sementara |

## 2. Hak akses per peran

| Fitur | Sebelum | Sesudah |
|---|---|---|
| Kelola pengguna (UC-02) | Founder **dan** Manajer, hanya freelancer | **Hanya Founder**; bisa membuat Manajer & Freelancer, ubah peran/spesialisasi/telepon/tarif, buka kunci, reset kata sandi |
| Nonaktifkan akun bertugas aktif | Langsung nonaktif | Peringatan + daftar tugas + pilihan alihkan dulu |
| Aturan Sistem | Tidak ada | Hanya Founder |
| Simpan Rekap Gaji | Tidak ada | Hanya Manajer; Founder melihat dan mengunduh |
| Takeover | Tidak ada | Founder/Manajer, hanya untuk tugas bermasalah (UML) |

## 3. Fitur baru per use case

| UC | Sebelum | Sesudah |
|---|---|---|
| 03 Proyek Cabang | Buat & lihat | + ubah, arsip (ditolak bila ada tugas belum selesai), nama duplikat ditolak |
| 04 Brief | Buat & hapus | + ubah, **Content Planner** (spreadsheet, baris = tugas, tambah kolom), freelancer hanya baca |
| 05 Assign Task | Judul, proyek, freelancer, prioritas, tenggat | + jenis konten, platform, format, brief, jadwal posting; tenggat < hari ini ditolak; notifikasi tugas baru |
| 06 Kanban | 5 status, filter dasar | 4 kolom sesuai Figma (Revisi di "Sedang Dikerjakan"), chip H-x, kartu merah, filter cabang/proyek/penanggung jawab/"Diambil alih"/"Butuh Bantuan" |
| 07 Dasbor | Ringkasan proyek | + jumlah per status, berisiko, tanpa pembaruan, butuh bantuan, antrean review |
| 08 Kalender | Tidak ada | Tenggat & jadwal posting, warna aman/mendekati/kritis/terlambat, filter proyek |
| 09 Update status (freelancer) | Tidak ada | Mulai kerjakan / kembalikan; tolak bila belum ada draf atau sudah dialihkan |
| 10 Notifikasi H-7/H-3/H-1 | Tidak ada | Penjadwal otomatis (Vercel Cron), eskalasi H-1 ke Manajer & Founder, deteksi tanpa pembaruan, posting terlambat, halaman Notifikasi |
| 11 Butuh Bantuan | Tidak ada | Kategori + keterangan wajib, bisa dicabut, masuk Eskalasi |
| 12 Takeover | Tidak ada | Modal konfirmasi + alasan, log pengalihan, notifikasi freelancer lama |
| 13 Unggah draf | Tautan HTTPS apa saja | Hanya Canva/CapCut/Google Drive; halaman Upload Terkunci vs Siap |
| 14 Review | Daftar submission | Antrean Review (versi draf, riwayat keputusan), pencatat & waktu review |
| 15 Revisi | Catatan revisi | + hitungan revisi; lebih dari 4 kali → eskalasi ke Founder |
| 16/17 Aset | Tidak ada | Bank aset (Brand/Referensi/Template/Foto/Footage), peringatan duplikat, log unduhan |
| 18 Laporan | Tidak ada | Per periode & cabang, drill-down, unduh CSV & PDF |
| 19 Rekap Gaji | Tidak ada | Sesuai desain FH-15/MH-16: tarif per freelancer, penyesuaian bonus/potongan, simpan per bulan, unduh |
| Tambahan Figma | — | Eskalasi, Aturan Sistem, Laporan Saya, Riwayat Tugas, Komentar, Panduan pertama kali, Profil dengan telepon |

## 4. Tampilan (frontend)

| | Sebelum | Sesudah |
|---|---|---|
| Sidebar | Satu menu untuk Founder & Manajer | Menu berbeda per peran sesuai Figma, dengan submenu |
| Gaya | Campuran (sebagian abu-abu generik) | Satu kit komponen mengikuti token Figma (Montserrat, ungu `#6C2BD9`, kartu membulat, tombol pill) |
| Halaman Freelancer | 1 halaman tugas | Tugas Saya, Detail Produksi, Upload Draft, Kalender, Notifikasi, Brief, Aset, Laporan Saya, Riwayat, Profil |
| Dropdown filter | `<select>` bawaan | Overlay dengan pencarian sesuai Figma |
| State halaman | Tidak konsisten | Loading, kosong, error, dan toast setelah aksi di setiap halaman baru |

## 5. Database

Model baru: `TaskStatusHistory`, `TaskComment`, `ScheduledNotification`,
`Escalation`, `SystemSetting`, `AssetDownloadLog`, `PayrollRecap`,
`PayrollRecapItem`. Kolom baru antara lain `Task` (jenis konten, platform,
format, brief, jadwal/waktu posting, hitungan revisi, waktu pembaruan,
berisiko, diambil alih), `User` (telepon, spesialisasi, tarif per karya,
penguncian login), `Asset` (kategori, cabang), `Brief` (kolom planner).

Dua migrasi baru (`20261201090000_*`, `20261201100000_*`) **belum
dijalankan** ke database mana pun.

## 6. Yang belum / perlu dicek sebelum dipakai

1. Jalankan migrasi di database uji dulu. Sebelumnya cek nama proyek ganda per
   klien (query ada di komentar migrasi).
2. Set `VITE_API_URL` (frontend) dan `CRON_SECRET` (backend) di Vercel.
3. Email ringkasan harian: baru toggle, belum mengirim email.
4. Unggah berkas draf: Figma menggambar unggah file, sistem memakai tautan
   (UML). Butuh keputusan + penyimpanan berkas bila ingin unggah file.
5. Avatar berupa inisial (aset gambar Figma tidak bisa diunduh di lingkungan
   ini).
6. Seed demo belum dijalankan (tidak ada PostgreSQL di lingkungan ini).
