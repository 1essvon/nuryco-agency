import { Request, Response } from 'express'
import prisma from '../config/prisma'

export async function getClients(req: Request, res: Response) {
  try {
    const clients = await prisma.client.findMany({
      where: {
        isActive: true,
      },
      include: {
        branches: {
          orderBy: {
            name: 'asc',
          },
        },
      },
      orderBy: {
        name: 'asc',
      },
    })

    return res.status(200).json({
      success: true,
      data: clients,
    })
  } catch (error) {
    console.error('Get clients error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal mengambil data client',
    })
  }
}

export async function createClient(req: Request, res: Response) {
  try {
    const { name, description } = req.body

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Nama client wajib diisi',
      })
    }

    const client = await prisma.client.create({
      data: {
        name: name.trim(),
        description: description?.trim() || null,
      },
      include: {
        branches: true,
      },
    })

    return res.status(201).json({
      success: true,
      message: 'Client berhasil dibuat',
      data: client,
    })
  } catch (error) {
    console.error('Create client error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal membuat client',
    })
  }
}

export async function createBranch(req: Request, res: Response) {
  try {
    const clientId = String(req.params.clientId)
    const { name, address } = req.body

    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({
        success: false,
        message: 'Nama branch wajib diisi',
      })
    }

    const client = await prisma.client.findUnique({
      where: { id: clientId },
    })

    if (!client || !client.isActive) {
      return res.status(404).json({
        success: false,
        message: 'Client tidak ditemukan atau tidak aktif',
      })
    }

    const branch = await prisma.branch.create({
      data: {
        name: name.trim(),
        address: address?.trim() || null,
        clientId,
      },
    })

    return res.status(201).json({
      success: true,
      message: 'Branch berhasil dibuat',
      data: branch,
    })
  } catch (error: any) {
    if (error.code === 'P2002') {
      return res.status(409).json({
        success: false,
        message: 'Nama branch sudah digunakan oleh client ini',
      })
    }

    console.error('Create branch error:', error)

    return res.status(500).json({
      success: false,
      message: 'Gagal membuat branch',
    })
  }
}
