CREATE UNIQUE INDEX "submissions_one_pending_per_task_user"
ON "submissions" ("taskId", "submittedById")
WHERE "status" = 'PENDING';
