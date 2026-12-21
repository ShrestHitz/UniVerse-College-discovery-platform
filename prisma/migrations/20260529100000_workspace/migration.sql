CREATE TABLE "AuthSession" (
    "tokenHash" TEXT NOT NULL PRIMARY KEY,
    "userId" INTEGER NOT NULL REFERENCES "User"("id") ON DELETE CASCADE,
    "expiresAt" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "AuthSession_expiresAt_idx" ON "AuthSession"("expiresAt");
CREATE INDEX "Cutoff_examId_category_year_idx" ON "Cutoff"("examId", "category", "year");
CREATE INDEX "PredictorSession_userId_createdAt_idx" ON "PredictorSession"("userId", "createdAt");
ALTER TABLE "College" ADD COLUMN "shortName" TEXT, ADD COLUMN "family" TEXT;
ALTER TABLE "SavedCollege" ADD COLUMN "note" TEXT NOT NULL DEFAULT '';
ALTER TABLE "College" ALTER COLUMN "rating" DROP NOT NULL, ALTER COLUMN "fees" DROP NOT NULL;
ALTER TABLE "Course" ALTER COLUMN "seats" DROP NOT NULL, ALTER COLUMN "fees" DROP NOT NULL;
