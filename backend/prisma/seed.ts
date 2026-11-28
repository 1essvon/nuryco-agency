
import 'dotenv/config'
import bcrypt from 'bcrypt'
import prisma from '../src/config/prisma'

async function main() {
  const name = process.env.SEED_FOUNDER_NAME
  const email = process.env.SEED_FOUNDER_EMAIL
  const password = process.env.SEED_FOUNDER_PASSWORD

  if (!name || !email || !password) {
    throw new Error('Founder seed environment variables are missing')
  }

  if (password.length < 12) {
    throw new Error('Founder password must be at least 12 characters')
  }

  const hashedPassword = await bcrypt.hash(password, 12)

  const founder = await prisma.user.upsert({
    where: { email },
    update: {
    name,
    password: hashedPassword,
    role: 'FOUNDER',
    isActive: true,
    },
    create: {
      name,
      email,
      password: hashedPassword,
      role: 'FOUNDER',
      isActive: true,
    },
  })

  console.log(`Founder account ready: ${founder.email}`)
}

main()
  .catch((error) => {
    console.error('Seed failed:', error)
    process.exitCode = 1
  })
  .finally(async () => {
    await prisma.$disconnect()
  })
