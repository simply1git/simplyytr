-- AlterTable: explicit opt-in autonomy policy (fail-closed default SUPERVISED)
ALTER TABLE "SystemSettings" ADD COLUMN IF NOT EXISTS "autonomyMode" TEXT NOT NULL DEFAULT 'SUPERVISED';
