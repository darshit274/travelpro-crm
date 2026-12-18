-- CreateEnum
CREATE TYPE "StaffRank" AS ENUM ('junior', 'senior');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "staff_rank" "StaffRank" NOT NULL DEFAULT 'junior';

