ALTER TABLE "Comparison" ADD COLUMN "course" TEXT,
    ADD COLUMN "living" INTEGER NOT NULL DEFAULT 10000,
    ADD COLUMN "selection" TEXT;
CREATE UNIQUE INDEX "Comparison_userId_selection_key" ON "Comparison"("userId", "selection");
CREATE INDEX "Course_collegeId_idx" ON "Course"("collegeId");
CREATE INDEX "Cutoff_courseId_category_year_idx" ON "Cutoff"("courseId", "category", "year");
CREATE INDEX "Cutoff_collegeId_year_idx" ON "Cutoff"("collegeId", "year");
