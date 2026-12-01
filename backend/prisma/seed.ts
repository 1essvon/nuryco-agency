import 'dotenv/config'
import bcrypt from 'bcrypt'
import { PrismaClient, type Prisma } from '@prisma/client'

const demoPassword = 'NurycoDemo2026!'
const bcryptRounds = 10
const localHosts = new Set(['localhost', '127.0.0.1', '[::1]'])

const users = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    name: 'Nadia Putri',
    email: 'founder.demo@nuryco.local',
    role: 'FOUNDER',
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    name: 'Arif Pratama',
    email: 'manager.arif.demo@nuryco.local',
    role: 'MANAGEMENT',
  },
  {
    id: '00000000-0000-4000-8000-000000000003',
    name: 'Maya Lestari',
    email: 'manager.maya.demo@nuryco.local',
    role: 'MANAGEMENT',
  },
  {
    id: '00000000-0000-4000-8000-000000000004',
    name: 'Raka Wijaya',
    email: 'freelancer.raka.demo@nuryco.local',
    role: 'FREELANCER',
  },
  {
    id: '00000000-0000-4000-8000-000000000005',
    name: 'Sinta Maharani',
    email: 'freelancer.sinta.demo@nuryco.local',
    role: 'FREELANCER',
  },
  {
    id: '00000000-0000-4000-8000-000000000006',
    name: 'Dimas Saputra',
    email: 'freelancer.dimas.demo@nuryco.local',
    role: 'FREELANCER',
  },
  {
    id: '00000000-0000-4000-8000-000000000007',
    name: 'Ayu Kartika',
    email: 'freelancer.ayu.demo@nuryco.local',
    role: 'FREELANCER',
  },
] as const

const clients = [
  {
    id: '10000000-0000-4000-8000-000000000001',
    name: 'Kopi Senja',
    description: 'Brand kopi lokal dengan kanal retail dan digital.',
    branchId: '11000000-0000-4000-8000-000000000001',
    branchName: 'Jakarta',
  },
  {
    id: '10000000-0000-4000-8000-000000000002',
    name: 'Ruang Rasa',
    description: 'Jaringan restoran yang berfokus pada pengalaman pelanggan.',
    branchId: '11000000-0000-4000-8000-000000000002',
    branchName: 'Bandung',
  },
  {
    id: '10000000-0000-4000-8000-000000000003',
    name: 'Langkah Sehat',
    description: 'Produk wellness untuk konsumen muda dan keluarga.',
    branchId: '11000000-0000-4000-8000-000000000003',
    branchName: 'Surabaya',
  },
  {
    id: '10000000-0000-4000-8000-000000000004',
    name: 'Karya Nusantara',
    description: 'Platform layanan kreatif untuk usaha berkembang.',
    branchId: '11000000-0000-4000-8000-000000000004',
    branchName: 'Yogyakarta',
  },
] as const

const projects = [
  {
    id: '20000000-0000-4000-8000-000000000001',
    name: 'Penyegaran Identitas Kopi Senja',
    description: 'Penyegaran visual brand dan materi kampanye digital.',
    status: 'ACTIVE',
    clientId: clients[0].id,
    branchId: clients[0].branchId,
    managerId: users[1].id,
    startDaysAgo: 18,
    endDaysFromNow: 35,
  },
  {
    id: '20000000-0000-4000-8000-000000000002',
    name: 'Optimasi Kanal Digital Ruang Rasa',
    description: 'Paket konten dan aset promosi untuk kanal digital.',
    status: 'ACTIVE',
    clientId: clients[1].id,
    branchId: clients[1].branchId,
    managerId: users[2].id,
    startDaysAgo: 12,
    endDaysFromNow: 28,
  },
  {
    id: '20000000-0000-4000-8000-000000000003',
    name: 'Kampanye Sehat Setiap Hari',
    description: 'Kampanye edukasi produk wellness lintas kanal.',
    status: 'COMPLETED',
    clientId: clients[2].id,
    branchId: clients[2].branchId,
    managerId: users[1].id,
    startDaysAgo: 72,
    endDaysFromNow: -9,
  },
  {
    id: '20000000-0000-4000-8000-000000000004',
    name: 'Peluncuran Karya Nusantara',
    description: 'Konten dan materi pendukung peluncuran platform.',
    status: 'ACTIVE',
    clientId: clients[3].id,
    branchId: clients[3].branchId,
    managerId: users[2].id,
    startDaysAgo: 8,
    endDaysFromNow: 42,
  },
] as const

const tasks = [
  {
    id: '30000000-0000-4000-8000-000000000001',
    title: 'Riset referensi visual brand',
    description: 'Kumpulkan referensi visual dan susun moodboard awal.',
    projectId: projects[0].id,
    managerId: users[1].id,
    freelancerId: users[3].id,
    status: 'TODO',
    priority: 'MEDIUM',
    deadlineDaysFromNow: 6,
  },
  {
    id: '30000000-0000-4000-8000-000000000002',
    title: 'Konsep desain kemasan',
    description: 'Kembangkan konsep kemasan untuk dua varian produk.',
    projectId: projects[0].id,
    managerId: users[1].id,
    freelancerId: users[4].id,
    status: 'IN_PROGRESS',
    priority: 'HIGH',
    deadlineDaysFromNow: 3,
  },
  {
    id: '30000000-0000-4000-8000-000000000003',
    title: 'Draf key visual kampanye',
    description: 'Siapkan draf key visual untuk ditinjau manajer.',
    projectId: projects[0].id,
    managerId: users[1].id,
    freelancerId: users[3].id,
    status: 'REVIEW',
    priority: 'URGENT',
    deadlineDaysFromNow: 1,
  },
  {
    id: '30000000-0000-4000-8000-000000000004',
    title: 'Paket konten menu digital',
    description: 'Buat aset menu digital untuk empat kategori utama.',
    projectId: projects[1].id,
    managerId: users[2].id,
    freelancerId: users[5].id,
    status: 'TODO',
    priority: 'LOW',
    deadlineDaysFromNow: 11,
  },
  {
    id: '30000000-0000-4000-8000-000000000005',
    title: 'Desain materi promosi akhir pekan',
    description: 'Revisi materi promosi mengikuti catatan reviewer.',
    projectId: projects[1].id,
    managerId: users[2].id,
    freelancerId: users[6].id,
    status: 'REVISION',
    priority: 'HIGH',
    deadlineDaysFromNow: 4,
  },
  {
    id: '30000000-0000-4000-8000-000000000006',
    title: 'Template story media sosial',
    description: 'Susun template story yang konsisten dengan identitas brand.',
    projectId: projects[1].id,
    managerId: users[2].id,
    freelancerId: users[5].id,
    status: 'IN_PROGRESS',
    priority: 'MEDIUM',
    deadlineDaysFromNow: 8,
  },
  {
    id: '30000000-0000-4000-8000-000000000007',
    title: 'Infografik kebiasaan sehat',
    description: 'Infografik edukasi untuk rangkaian kampanye digital.',
    projectId: projects[2].id,
    managerId: users[1].id,
    freelancerId: users[3].id,
    status: 'COMPLETED',
    priority: 'MEDIUM',
    deadlineDaysFromNow: -22,
  },
  {
    id: '30000000-0000-4000-8000-000000000008',
    title: 'Video pendek pengenalan produk',
    description: 'Video pendek untuk kanal sosial dan halaman produk.',
    projectId: projects[2].id,
    managerId: users[1].id,
    freelancerId: users[4].id,
    status: 'COMPLETED',
    priority: 'HIGH',
    deadlineDaysFromNow: -18,
  },
  {
    id: '30000000-0000-4000-8000-000000000009',
    title: 'Laporan performa kampanye',
    description: 'Rangkuman performa konten dan pembelajaran kampanye.',
    projectId: projects[2].id,
    managerId: users[1].id,
    freelancerId: users[6].id,
    status: 'COMPLETED',
    priority: 'LOW',
    deadlineDaysFromNow: -12,
  },
  {
    id: '30000000-0000-4000-8000-000000000010',
    title: 'Panduan visual peluncuran',
    description: 'Dokumentasikan penggunaan visual untuk materi peluncuran.',
    projectId: projects[3].id,
    managerId: users[2].id,
    freelancerId: users[6].id,
    status: 'TODO',
    priority: 'MEDIUM',
    deadlineDaysFromNow: 16,
  },
  {
    id: '30000000-0000-4000-8000-000000000011',
    title: 'Banner halaman peluncuran',
    description: 'Siapkan opsi banner desktop dan mobile untuk direview.',
    projectId: projects[3].id,
    managerId: users[2].id,
    freelancerId: users[5].id,
    status: 'REVIEW',
    priority: 'HIGH',
    deadlineDaysFromNow: 2,
  },
  {
    id: '30000000-0000-4000-8000-000000000012',
    title: 'Aset pengumuman media sosial',
    description: 'Buat rangkaian aset pengumuman untuk kanal sosial.',
    projectId: projects[3].id,
    managerId: users[2].id,
    freelancerId: users[4].id,
    status: 'IN_PROGRESS',
    priority: 'URGENT',
    deadlineDaysFromNow: 5,
  },
] as const

const submissions = [
  {
    id: '40000000-0000-4000-8000-000000000001',
    taskId: tasks[2].id,
    submittedById: tasks[2].freelancerId,
    status: 'PENDING',
    notes: 'Draf awal siap untuk ditinjau.',
    fileUrl: 'https://example.com/demo-assets/key-visual-draft',
  },
  {
    id: '40000000-0000-4000-8000-000000000002',
    taskId: tasks[4].id,
    submittedById: tasks[4].freelancerId,
    status: 'REJECTED',
    notes: 'Versi pertama materi promosi.',
    fileUrl: 'https://example.com/demo-assets/weekend-promo-v1',
  },
  {
    id: '40000000-0000-4000-8000-000000000003',
    taskId: tasks[6].id,
    submittedById: tasks[6].freelancerId,
    status: 'APPROVED',
    notes: 'Infografik final.',
    fileUrl: 'https://example.com/demo-assets/healthy-habits-final',
  },
  {
    id: '40000000-0000-4000-8000-000000000004',
    taskId: tasks[7].id,
    submittedById: tasks[7].freelancerId,
    status: 'APPROVED',
    notes: 'Video final telah disetujui.',
    fileUrl: 'https://example.com/demo-assets/product-intro-final',
  },
  {
    id: '40000000-0000-4000-8000-000000000005',
    taskId: tasks[8].id,
    submittedById: tasks[8].freelancerId,
    status: 'APPROVED',
    notes: 'Laporan final.',
    fileUrl: 'https://example.com/demo-assets/campaign-report-final',
  },
  {
    id: '40000000-0000-4000-8000-000000000006',
    taskId: tasks[10].id,
    submittedById: tasks[10].freelancerId,
    status: 'PENDING',
    notes: 'Dua opsi banner siap ditinjau.',
    fileUrl: 'https://example.com/demo-assets/launch-banner-draft',
  },
] as const

const revisions = [
  {
    id: '50000000-0000-4000-8000-000000000001',
    submissionId: submissions[1].id,
    reviewerId: tasks[4].managerId,
    notes: 'Perjelas hierarki informasi dan sesuaikan kontras warna.',
  },
] as const

const briefs = [
  {
    id: '60000000-0000-4000-8000-000000000001',
    projectId: projects[0].id,
    createdById: projects[0].managerId,
    title: 'Brief penyegaran brand',
    content: 'Pertahankan karakter hangat brand dan tingkatkan keterbacaan pada kanal digital.',
  },
  {
    id: '60000000-0000-4000-8000-000000000002',
    projectId: projects[1].id,
    createdById: projects[1].managerId,
    title: 'Brief konten Ruang Rasa',
    content: 'Tampilkan menu dengan gaya bersih, ramah, dan konsisten di seluruh kanal.',
  },
  {
    id: '60000000-0000-4000-8000-000000000003',
    projectId: projects[2].id,
    createdById: projects[2].managerId,
    title: 'Brief kampanye edukasi',
    content: 'Sampaikan informasi kebiasaan sehat secara ringkas dan mudah dipahami.',
  },
  {
    id: '60000000-0000-4000-8000-000000000004',
    projectId: projects[3].id,
    createdById: projects[3].managerId,
    title: 'Brief peluncuran platform',
    content: 'Bangun pengenalan platform dan arahkan audiens ke halaman peluncuran.',
  },
] as const

function assertSafeDemoTarget(): void {
  const nodeEnv = process.env.NODE_ENV ?? 'development'
  if (nodeEnv !== 'development') {
    throw new Error('Demo seed hanya diizinkan saat NODE_ENV=development')
  }

  const databaseUrl = process.env.DATABASE_URL
  if (!databaseUrl) {
    throw new Error('DATABASE_URL tidak tersedia')
  }

  let parsed: URL
  try {
    parsed = new URL(databaseUrl)
  } catch {
    throw new Error('DATABASE_URL tidak valid')
  }

  const hostname = parsed.hostname.toLowerCase()
  const productionHost =
    'ep-bold-tooth-bi0sjxzl-pooler.c-5.ap-southeast-1.aws.neon.tech'

  if (hostname === productionHost) {
    throw new Error('Demo seed ditolak: production database tidak diizinkan')
  }

  if (localHosts.has(hostname)) {
    if (process.env.DEMO_SEED_CONFIRM_LOCAL !== 'true') {
      throw new Error('Set DEMO_SEED_CONFIRM_LOCAL=true untuk database lokal')
    }
    return
  }

  const allowedHost = process.env.DEMO_SEED_ALLOWED_HOST?.trim().toLowerCase()

  if (
    !hostname.endsWith('.neon.tech') ||
    process.env.DEMO_SEED_CONFIRM_QA !== 'true' ||
    !allowedHost ||
    hostname !== allowedHost
  ) {
    throw new Error('Demo seed ditolak: target bukan database QA yang dikonfirmasi')
  }

  console.log('QA database target confirmed:', hostname)
}

function dateOffset(days: number): Date {
  const date = new Date()
  date.setUTCHours(12, 0, 0, 0)
  date.setUTCDate(date.getUTCDate() + days)
  return date
}

async function seedDemoData(): Promise<void> {
  assertSafeDemoTarget()
  const prisma = new PrismaClient()

  try {
    const hashedPassword = await bcrypt.hash(demoPassword, bcryptRounds)

    for (const user of users) {
      await prisma.user.upsert({
        where: { id: user.id },
        update: {
          name: user.name,
          email: user.email,
          password: hashedPassword,
          role: user.role,
          isActive: true,
        },
        create: {
          ...user,
          password: hashedPassword,
          isActive: true,
        },
      })
    }

    for (const client of clients) {
      await prisma.client.upsert({
        where: { id: client.id },
        update: {
          name: client.name,
          description: client.description,
          isActive: true,
        },
        create: {
          id: client.id,
          name: client.name,
          description: client.description,
          isActive: true,
        },
      })
      await prisma.branch.upsert({
        where: { id: client.branchId },
        update: {
          name: client.branchName,
          clientId: client.id,
        },
        create: {
          id: client.branchId,
          name: client.branchName,
          clientId: client.id,
        },
      })
    }

    for (const project of projects) {
      await prisma.project.upsert({
        where: { id: project.id },
        update: {
          name: project.name,
          description: project.description,
          status: project.status,
          startDate: dateOffset(-project.startDaysAgo),
          endDate: dateOffset(project.endDaysFromNow),
          clientId: project.clientId,
          branchId: project.branchId,
          createdById: project.managerId,
        },
        create: {
          id: project.id,
          name: project.name,
          description: project.description,
          status: project.status,
          startDate: dateOffset(-project.startDaysAgo),
          endDate: dateOffset(project.endDaysFromNow),
          clientId: project.clientId,
          branchId: project.branchId,
          createdById: project.managerId,
        },
      })
    }

    for (const brief of briefs) {
      await prisma.brief.upsert({
        where: { id: brief.id },
        update: brief,
        create: { id: brief.id, ...brief },
      })
    }

    for (const task of tasks) {
      await prisma.task.upsert({
        where: { id: task.id },
        update: {
          title: task.title,
          description: task.description,
          status: task.status,
          priority: task.priority,
          deadline: dateOffset(task.deadlineDaysFromNow),
          projectId: task.projectId,
          createdById: task.managerId,
        },
        create: {
          id: task.id,
          title: task.title,
          description: task.description,
          status: task.status,
          priority: task.priority,
          deadline: dateOffset(task.deadlineDaysFromNow),
          projectId: task.projectId,
          createdById: task.managerId,
        },
      })
      await prisma.taskAssignment.upsert({
        where: { id: `31000000-0000-4000-8000-${task.id.slice(-12)}` },
        update: {
          taskId: task.id,
          userId: task.freelancerId,
          status: 'ACTIVE',
          removedAt: null,
        },
        create: {
          id: `31000000-0000-4000-8000-${task.id.slice(-12)}`,
          taskId: task.id,
          userId: task.freelancerId,
          status: 'ACTIVE',
        },
      })
    }

    for (const submission of submissions) {
      await prisma.submission.upsert({
        where: { id: submission.id },
        update: submission,
        create: { id: submission.id, ...submission },
      })
    }

    for (const revision of revisions) {
      await prisma.revision.upsert({
        where: { id: revision.id },
        update: revision,
        create: { id: revision.id, ...revision },
      })
    }

    const counts: Prisma.PrismaPromise<number>[] = [
      prisma.user.count({ where: { id: { in: users.map(({ id }) => id) } } }),
      prisma.project.count({ where: { id: { in: projects.map(({ id }) => id) } } }),
      prisma.task.count({ where: { id: { in: tasks.map(({ id }) => id) } } }),
      prisma.taskAssignment.count({
        where: { id: { in: tasks.map(({ id }) => `31000000-0000-4000-8000-${id.slice(-12)}`) } },
      }),
      prisma.submission.count({ where: { id: { in: submissions.map(({ id }) => id) } } }),
      prisma.revision.count({ where: { id: { in: revisions.map(({ id }) => id) } } }),
    ]
    const [userCount, projectCount, taskCount, assignmentCount, submissionCount, revisionCount] =
      await prisma.$transaction(counts)

    console.log(
      `Demo seed complete: ${userCount} users, ${projectCount} projects, ${taskCount} tasks, ${assignmentCount} assignments, ${submissionCount} submissions, ${revisionCount} revisions.`,
    )
  } finally {
    await prisma.$disconnect()
  }
}

seedDemoData().catch((error: unknown) => {
  const errorType = error instanceof Error ? error.name : 'UnknownError'
  console.error(`Demo seed failed (${errorType}); connection details are intentionally omitted.`)
  process.exitCode = 1
})
