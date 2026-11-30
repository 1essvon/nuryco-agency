import 'dotenv/config'
import prisma from '../config/prisma'
import {
  createPendingSubmissionPreflightReport,
  type PendingSubmissionDuplicateGroup,
} from '../utils/pending-submission-preflight'

async function main(): Promise<void> {
  let exitCode = 0

  try {
    const groups = await prisma.$queryRaw<PendingSubmissionDuplicateGroup[]>`
      SELECT
        "taskId"::text AS "taskId",
        "submittedById"::text AS "submittedById",
        ARRAY_AGG("id"::text ORDER BY "id") AS "submissionIds",
        COUNT(*)::text AS "rowCount"
      FROM "submissions"
      WHERE "status" = 'PENDING'
      GROUP BY "taskId", "submittedById"
      HAVING COUNT(*) > 1
      ORDER BY "taskId", "submittedById"
    `
    const report = createPendingSubmissionPreflightReport(groups)

    for (const line of report.lines) {
      if (report.exitCode === 0) {
        console.log(line)
      } else {
        console.error(line)
      }
    }
    exitCode = report.exitCode
  } catch {
    console.error(
      'Preflight failed: could not read pending submissions. Verify the target database URL and connectivity.',
    )
    exitCode = 2
  } finally {
    try {
      await prisma.$disconnect()
    } catch {
      console.error('Preflight failed to close its database connection.')
      exitCode = 2
    }
  }

  process.exitCode = exitCode
}

void main()
