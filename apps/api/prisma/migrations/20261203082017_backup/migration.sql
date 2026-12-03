-- CreateEnum
CREATE TYPE "BackupKind" AS ENUM ('MANUAL', 'SCHEDULED', 'PRE_RESTORE', 'IMPORTED');

-- CreateEnum
CREATE TYPE "BackupStatus" AS ENUM ('RUNNING', 'DONE', 'FAILED');

-- CreateTable
CREATE TABLE "backup_runs" (
    "id" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "kind" "BackupKind" NOT NULL,
    "status" "BackupStatus" NOT NULL DEFAULT 'RUNNING',
    "encrypted" BOOLEAN NOT NULL DEFAULT false,
    "sizeBytes" INTEGER,
    "tables" INTEGER,
    "rows" INTEGER,
    "schemaVersion" TEXT,
    "sha256" TEXT,
    "note" TEXT,
    "error" TEXT,
    "createdById" TEXT,
    "createdByName" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),
    "restoredAt" TIMESTAMP(3),
    "restoredByName" TEXT,

    CONSTRAINT "backup_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "backup_runs_fileName_key" ON "backup_runs"("fileName");

-- CreateIndex
CREATE INDEX "backup_runs_createdAt_idx" ON "backup_runs"("createdAt");
