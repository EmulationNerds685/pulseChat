-- CreateEnum
CREATE TYPE "AvatarMode" AS ENUM ('PHOTO', 'COLOR');

-- AlterTable
ALTER TABLE "User" ADD COLUMN "avatarMode" "AvatarMode" NOT NULL DEFAULT 'PHOTO';
