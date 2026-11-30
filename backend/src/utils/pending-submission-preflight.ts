export interface PendingSubmissionDuplicateGroup {
  taskId: string
  submittedById: string
  submissionIds: string[]
  rowCount: string
}

export interface PendingSubmissionPreflightReport {
  exitCode: 0 | 1
  lines: string[]
}

export function createPendingSubmissionPreflightReport(
  groups: PendingSubmissionDuplicateGroup[],
): PendingSubmissionPreflightReport {
  if (groups.length === 0) {
    return {
      exitCode: 0,
      lines: ['Preflight passed: no duplicate pending submissions.'],
    }
  }

  const totalRows = groups.reduce((sum, group) => sum + BigInt(group.rowCount), 0n)
  const lines = [
    `Preflight blocked: ${groups.length} duplicate group(s), ${totalRows} pending submission row(s).`,
    ...groups.map(
      (group) =>
        `taskId=${group.taskId} submittedById=${group.submittedById} submissionIds=${group.submissionIds.join(',')}`,
    ),
  ]

  return { exitCode: 1, lines }
}
