-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('invited', 'active');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "account_status" "AccountStatus" NOT NULL DEFAULT 'invited';
