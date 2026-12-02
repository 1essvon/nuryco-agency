<div align="center">

# Nuryco Agency Management System

Sistem manajemen produksi konten untuk Nuryco Agency: dari brief klien,
pembagian tugas ke freelancer, review draf, sampai rekap gaji.

### 🔗 [**Buka aplikasi → nuryco-agency-frontend.vercel.app**](https://nuryco-agency-frontend.vercel.app)

![React](https://img.shields.io/badge/React-20232A?logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?logo=tailwindcss&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?logo=express&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-2D3748?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)
![Vercel](https://img.shields.io/badge/Deployed_on-Vercel-000000?logo=vercel&logoColor=white)

</div>

---

## Tautan

| | URL |
|---|---|
| Aplikasi (frontend) | https://nuryco-agency-frontend.vercel.app |
| API (backend) | https://nurycoagency.vercel.app/api |
| Cek status API | https://nurycoagency.vercel.app/api/health |

Akun dibuat oleh Founder dari menu **Pengguna**; tidak ada pendaftaran mandiri.

## Fitur

**Founder**
- Dasbor ringkasan: tugas berisiko, butuh bantuan, dan tanpa pembaruan
- Kelola klien, proyek, content planner, dan review draf
- Kelola pengguna (Manajer & Freelancer): buka kunci akun, reset kata sandi
- Aturan sistem

**Manajer**
- Papan Kanban dan detail tugas
- Eskalasi, laporan, dan rekap gaji (simpan & unduh)
- Takeover tugas bermasalah

**Freelancer**
- Daftar tugas dan brief milik sendiri
- Unggah draf, riwayat, dan laporan pribadi
- Ajukan permintaan bantuan

**Semua peran**
- Kalender, notifikasi, dan pustaka aset
- Pengingat tenggat otomatis (H-7 / H-3 / H-1) lewat Vercel Cron
- Akun terkunci 15 menit setelah 5 kali gagal login

## Tech Stack

| Lapisan | Teknologi |
|---|---|
| Frontend | React, TypeScript, Vite, Tailwind CSS, shadcn/ui |
| Backend | Node.js, Express, TypeScript, Prisma ORM, JWT |
| Database | PostgreSQL (Neon) |
| Hosting | Vercel (2 project: frontend & backend) |

## Struktur Proyek

```
.
├── frontend/                 # Aplikasi React (Vite)
├── backend/                  # REST API Express + Prisma
│   └── prisma/               # Skema & migrasi database
├── docs/                     # Catatan penyelarasan UML & Figma
├── CLOUD_DEPLOYMENT_GUIDE.md # Panduan deploy Vercel + Neon
└── render.yaml               # Alternatif deploy backend (opsional)
```

## Menjalankan Secara Lokal

Butuh Node.js 22+ dan PostgreSQL.

```bash
# Backend
cd backend
cp .env.example .env        # isi DATABASE_URL dan JWT_SECRET
npm ci
npx prisma migrate deploy
npm run dev                 # http://localhost:5000

# Frontend (terminal lain)
cd frontend
cp .env.example .env        # VITE_API_URL=http://localhost:5000/api
npm ci
npm run dev                 # http://localhost:5173
```

Build production frontend wajib punya `VITE_API_URL`; tanpa itu aplikasi
berhenti dengan pesan error yang jelas.

## Tes

```bash
cd backend && npm test
cd frontend && npm test && npm run lint
```

## Deploy

Setiap push ke `main` otomatis di-deploy oleh Vercel. Variabel lingkungan
yang dibutuhkan dan langkah lengkapnya ada di
[`CLOUD_DEPLOYMENT_GUIDE.md`](CLOUD_DEPLOYMENT_GUIDE.md).

## Dokumentasi

- [`docs/RINGKASAN_PERUBAHAN.md`](docs/RINGKASAN_PERUBAHAN.md): ringkasan perubahan sebelum vs sesudah
- [`docs/ALIGNMENT_NOTES.md`](docs/ALIGNMENT_NOTES.md): penyelarasan per use case
- [`docs/UML_REVISIONS.md`](docs/UML_REVISIONS.md): revisi yang perlu dipindah ke dokumen UML
