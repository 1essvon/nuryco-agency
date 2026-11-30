import assert from 'node:assert/strict'
import test from 'node:test'
import { createPendingSubmissionPreflightReport } from '../utils/pending-submission-preflight'

test('preflight passes when no duplicate pending submissions are found', () => {
  assert.deepEqual(createPendingSubmissionPreflightReport([]), {
    exitCode: 0,
    lines: ['Preflight passed: no duplicate pending submissions.'],
  })
})

test('preflight blocks duplicate groups and reports only counts and record IDs', () => {
  const report = createPendingSubmissionPreflightReport([
    {
      taskId: 'task-id-1',
      submittedById: 'freelancer-id-1',
      submissionIds: ['submission-id-1', 'submission-id-2'],
      rowCount: '2',
    },
    {
      taskId: 'task-id-2',
      submittedById: 'freelancer-id-2',
      submissionIds: ['submission-id-3', 'submission-id-4', 'submission-id-5'],
      rowCount: '3',
    },
  ])

  assert.equal(report.exitCode, 1)
  assert.equal(
    report.lines[0],
    'Preflight blocked: 2 duplicate group(s), 5 pending submission row(s).',
  )
  assert.match(report.lines[1], /taskId=task-id-1 submittedById=freelancer-id-1/)
  assert.match(report.lines[1], /submissionIds=submission-id-1,submission-id-2/)
  assert.doesNotMatch(report.lines.join('\n'), /email|name|notes|fileUrl/i)
})
