-- CreateEnum
CREATE TYPE "lumina"."ClaimSource" AS ENUM ('SHEETS', 'LUMINA');

-- AlterTable
ALTER TABLE "lumina"."AllocClaim" ADD COLUMN     "assignedReviewerId" VARCHAR(20),
ADD COLUMN     "requestedById" VARCHAR(20),
ADD COLUMN     "reviewedAt" TIMESTAMPTZ,
ADD COLUMN     "reviewedById" VARCHAR(20),
ADD COLUMN     "source" "lumina"."ClaimSource" NOT NULL DEFAULT 'SHEETS';

-- CreateIndex
CREATE INDEX "AllocClaim_source_requestedById_idx" ON "lumina"."AllocClaim"("source", "requestedById");

-- CreateIndex
CREATE INDEX "AllocClaim_assignedReviewerId_idx" ON "lumina"."AllocClaim"("assignedReviewerId");

-- CreateIndex
CREATE INDEX "AllocClaim_reviewedById_idx" ON "lumina"."AllocClaim"("reviewedById");

-- AddForeignKey
ALTER TABLE "lumina"."AllocClaim" ADD CONSTRAINT "AllocClaim_requestedById_fkey" FOREIGN KEY ("requestedById") REFERENCES "lumina"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."AllocClaim" ADD CONSTRAINT "AllocClaim_assignedReviewerId_fkey" FOREIGN KEY ("assignedReviewerId") REFERENCES "lumina"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lumina"."AllocClaim" ADD CONSTRAINT "AllocClaim_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "lumina"."Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
