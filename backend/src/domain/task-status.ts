import type { TaskStatus } from '@prisma/client'

/**
 * Status transitions that may be set directly (PUT /api/tasks/:id or the
 * freelancer status endpoint). Other transitions only happen through
 * dedicated workflows:
 *   - REVIEW     <- submitting a draft (UC-13)
 *   - COMPLETED  <- approving a submission (UC-14)
 *   - REVISION   <- requesting a revision (UC-15)
 */
const MANUAL_TRANSITIONS: Record<TaskStatus, TaskStatus[]> = {
  TODO: ['IN_PROGRESS'],
  IN_PROGRESS: ['TODO'],
  REVISION: ['IN_PROGRESS'],
  REVIEW: [],
  COMPLETED: [],
}

export type TransitionCheck =
  | { ok: true }
  | { ok: false; code: 'NO_CHANGE' | 'WORKFLOW_ONLY' | 'INVALID'; message: string }

export function checkManualTransition(from: TaskStatus, to: TaskStatus): TransitionCheck {
  if (from === to) {
    return { ok: false, code: 'NO_CHANGE', message: 'Status tugas tidak berubah' }
  }
  if (to === 'COMPLETED') {
    return {
      ok: false,
      code: 'WORKFLOW_ONLY',
      message: 'Status Selesai hanya dapat diberikan lewat persetujuan review',
    }
  }
  if (to === 'REVIEW') {
    return {
      ok: false,
      code: 'WORKFLOW_ONLY',
      message: 'Unggah draf terlebih dahulu untuk mengirim tugas ke Menunggu Review',
    }
  }
  if (to === 'REVISION') {
    return {
      ok: false,
      code: 'WORKFLOW_ONLY',
      message: 'Status revisi hanya dapat diberikan lewat Minta Revisi',
    }
  }
  if (!MANUAL_TRANSITIONS[from].includes(to)) {
    return {
      ok: false,
      code: 'INVALID',
      message: `Perubahan status dari ${from} ke ${to} tidak diizinkan`,
    }
  }
  return { ok: true }
}
