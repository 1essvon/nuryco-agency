-- Align schema with the UML (UC-01..UC-19) and the Figma Hi-Fi v2 design.
-- REVIEW BEFORE APPLYING TO PRODUCTION:
--   * "projects_clientId_name_key" fails if a client already has two projects
--     with the same name. Check first:
--       SELECT "clientId", name, count(*) FROM projects GROUP BY 1,2 HAVING count(*) > 1;
--   * Not applied to any database as part of this change.

-- CreateEnum
CREATE TYPE "Specialization" AS ENUM ('WRITER', 'DESIGNER', 'EDITOR');

-- CreateEnum
CREATE TYPE "ContentType" AS ENUM ('SCRIPT', 'DESIGN', 'VIDEO', 'PHOTO');

-- CreateEnum
CREATE TYPE "HelpCategory" AS ENUM ('TIME', 'MATERIAL', 'BRIEF_UNCLEAR', 'OTHER');

-- CreateEnum
CREATE TYPE "AssetCategory" AS ENUM ('BRAND', 'REFERENCE', 'TEMPLATE', 'PHOTO', 'FOOTAGE');

-- CreateEnum
CREATE TYPE "ScheduledNotificationStatus" AS ENUM ('PENDING', 'SENT', 'CANCELLED');

-- CreateEnum
CREATE TYPE "EscalationType" AS ENUM ('HELP_REQUEST', 'AT_RISK', 'NO_UPDATE', 'REVISION_EXCESS');

-- CreateEnum
CREATE TYPE "EscalationStatus" AS ENUM ('OPEN', 'HANDLED', 'DISMISSED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "NotificationType" ADD VALUE 'H_7';
ALTER TYPE "NotificationType" ADD VALUE 'H_3';
ALTER TYPE "NotificationType" ADD VALUE 'H_1';
ALTER TYPE "NotificationType" ADD VALUE 'AT_RISK';
ALTER TYPE "NotificationType" ADD VALUE 'NO_UPDATE';
ALTER TYPE "NotificationType" ADD VALUE 'TAKEOVER';
ALTER TYPE "NotificationType" ADD VALUE 'REVISION_ESCALATION';
ALTER TYPE "NotificationType" ADD VALUE 'DRAFT_SUBMITTED';
ALTER TYPE "NotificationType" ADD VALUE 'POST_LATE';
ALTER TYPE "NotificationType" ADD VALUE 'TASK_DONE';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "onboardedAt" TIMESTAMP(3),
ADD COLUMN     "phone" TEXT,
ADD COLUMN     "specialization" "Specialization";

-- AlterTable
ALTER TABLE "projects" ADD COLUMN     "archivedAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "tasks" ADD COLUMN     "atRiskAt" TIMESTAMP(3),
ADD COLUMN     "briefId" UUID,
ADD COLUMN     "contentType" "ContentType",
ADD COLUMN     "postedAt" TIMESTAMP(3),
ADD COLUMN     "revisionCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "scheduledPostAt" TIMESTAMP(3),
ADD COLUMN     "statusUpdatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "takenOverAt" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "submissions" ADD COLUMN     "reviewedAt" TIMESTAMP(3),
ADD COLUMN     "reviewedById" UUID;

-- AlterTable
ALTER TABLE "notifications" ADD COLUMN     "taskId" UUID;

-- AlterTable
ALTER TABLE "assets" ADD COLUMN     "branchId" UUID,
ADD COLUMN     "category" "AssetCategory" NOT NULL DEFAULT 'REFERENCE',
ADD COLUMN     "takenAt" TIMESTAMP(3),
ALTER COLUMN "projectId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "help_requests" ADD COLUMN     "category" "HelpCategory" NOT NULL DEFAULT 'OTHER';

-- AlterTable
ALTER TABLE "takeovers" ADD COLUMN     "fromUserId" UUID,
ADD COLUMN     "fromUserIds" UUID[];

-- CreateTable
CREATE TABLE "task_status_history" (
    "id" UUID NOT NULL,
    "fromStatus" "TaskStatus",
    "toStatus" "TaskStatus" NOT NULL,
    "note" TEXT,
    "taskId" UUID NOT NULL,
    "changedById" UUID,
    "changedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_status_history_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "task_comments" (
    "id" UUID NOT NULL,
    "content" TEXT NOT NULL,
    "taskId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "task_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "scheduled_notifications" (
    "id" UUID NOT NULL,
    "type" "NotificationType" NOT NULL,
    "sendAt" TIMESTAMP(3) NOT NULL,
    "status" "ScheduledNotificationStatus" NOT NULL DEFAULT 'PENDING',
    "sentAt" TIMESTAMP(3),
    "taskId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "scheduled_notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "escalations" (
    "id" UUID NOT NULL,
    "type" "EscalationType" NOT NULL,
    "status" "EscalationStatus" NOT NULL DEFAULT 'OPEN',
    "note" TEXT,
    "taskId" UUID NOT NULL,
    "helpRequestId" UUID,
    "resolvedById" UUID,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "escalations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "reminderH7Enabled" BOOLEAN NOT NULL DEFAULT true,
    "reminderH3Enabled" BOOLEAN NOT NULL DEFAULT true,
    "escalationH1Enabled" BOOLEAN NOT NULL DEFAULT true,
    "noUpdateDetection" BOOLEAN NOT NULL DEFAULT true,
    "latePostingWarning" BOOLEAN NOT NULL DEFAULT true,
    "dailyEmailDigest" BOOLEAN NOT NULL DEFAULT false,
    "nearDeadlineDays" INTEGER NOT NULL DEFAULT 3,
    "criticalDeadlineDays" INTEGER NOT NULL DEFAULT 1,
    "noUpdateDays" INTEGER NOT NULL DEFAULT 3,
    "updatedById" UUID,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "system_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "asset_download_logs" (
    "id" UUID NOT NULL,
    "assetId" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "downloadedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "asset_download_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "honor_rates" (
    "id" UUID NOT NULL,
    "contentType" "ContentType" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "honor_rates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_recaps" (
    "id" UUID NOT NULL,
    "periodStart" TIMESTAMP(3) NOT NULL,
    "periodEnd" TIMESTAMP(3) NOT NULL,
    "notes" TEXT,
    "total" DECIMAL(14,2) NOT NULL,
    "createdById" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payroll_recaps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payroll_recap_items" (
    "id" UUID NOT NULL,
    "completedCount" INTEGER NOT NULL,
    "breakdown" JSONB NOT NULL,
    "baseAmount" DECIMAL(14,2) NOT NULL,
    "adjustment" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "adjustmentNote" TEXT,
    "total" DECIMAL(14,2) NOT NULL,
    "onTimeCount" INTEGER NOT NULL DEFAULT 0,
    "avgRevisions" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "recapId" UUID NOT NULL,
    "freelancerId" UUID NOT NULL,

    CONSTRAINT "payroll_recap_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "task_status_history_taskId_changedAt_idx" ON "task_status_history"("taskId", "changedAt");

-- CreateIndex
CREATE INDEX "task_comments_taskId_createdAt_idx" ON "task_comments"("taskId", "createdAt");

-- CreateIndex
CREATE INDEX "scheduled_notifications_status_sendAt_idx" ON "scheduled_notifications"("status", "sendAt");

-- CreateIndex
CREATE INDEX "scheduled_notifications_taskId_idx" ON "scheduled_notifications"("taskId");

-- CreateIndex
CREATE INDEX "escalations_status_type_idx" ON "escalations"("status", "type");

-- CreateIndex
CREATE INDEX "escalations_taskId_idx" ON "escalations"("taskId");

-- CreateIndex
CREATE INDEX "asset_download_logs_assetId_idx" ON "asset_download_logs"("assetId");

-- CreateIndex
CREATE INDEX "asset_download_logs_userId_idx" ON "asset_download_logs"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "honor_rates_contentType_key" ON "honor_rates"("contentType");

-- CreateIndex
CREATE INDEX "payroll_recaps_periodStart_periodEnd_idx" ON "payroll_recaps"("periodStart", "periodEnd");

-- CreateIndex
CREATE INDEX "payroll_recap_items_recapId_idx" ON "payroll_recap_items"("recapId");

-- CreateIndex
CREATE UNIQUE INDEX "projects_clientId_name_key" ON "projects"("clientId", "name");

-- CreateIndex
CREATE INDEX "tasks_briefId_idx" ON "tasks"("briefId");

-- CreateIndex
CREATE INDEX "notifications_taskId_idx" ON "notifications"("taskId");

-- CreateIndex
CREATE INDEX "assets_branchId_idx" ON "assets"("branchId");

-- CreateIndex
CREATE INDEX "assets_category_idx" ON "assets"("category");

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_briefId_fkey" FOREIGN KEY ("briefId") REFERENCES "briefs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submissions" ADD CONSTRAINT "submissions_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assets" ADD CONSTRAINT "assets_branchId_fkey" FOREIGN KEY ("branchId") REFERENCES "branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "takeovers" ADD CONSTRAINT "takeovers_fromUserId_fkey" FOREIGN KEY ("fromUserId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_status_history" ADD CONSTRAINT "task_status_history_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_status_history" ADD CONSTRAINT "task_status_history_changedById_fkey" FOREIGN KEY ("changedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_comments" ADD CONSTRAINT "task_comments_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "task_comments" ADD CONSTRAINT "task_comments_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheduled_notifications" ADD CONSTRAINT "scheduled_notifications_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "scheduled_notifications" ADD CONSTRAINT "scheduled_notifications_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escalations" ADD CONSTRAINT "escalations_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escalations" ADD CONSTRAINT "escalations_helpRequestId_fkey" FOREIGN KEY ("helpRequestId") REFERENCES "help_requests"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "escalations" ADD CONSTRAINT "escalations_resolvedById_fkey" FOREIGN KEY ("resolvedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "system_settings" ADD CONSTRAINT "system_settings_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_download_logs" ADD CONSTRAINT "asset_download_logs_assetId_fkey" FOREIGN KEY ("assetId") REFERENCES "assets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "asset_download_logs" ADD CONSTRAINT "asset_download_logs_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_recaps" ADD CONSTRAINT "payroll_recaps_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_recap_items" ADD CONSTRAINT "payroll_recap_items_recapId_fkey" FOREIGN KEY ("recapId") REFERENCES "payroll_recaps"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payroll_recap_items" ADD CONSTRAINT "payroll_recap_items_freelancerId_fkey" FOREIGN KEY ("freelancerId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Default system settings row (FH-16).
INSERT INTO "system_settings" ("id", "updatedAt") VALUES (1, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

-- Existing tasks start their "last update" clock at their last modification.
UPDATE "tasks" SET "statusUpdatedAt" = "updatedAt";
