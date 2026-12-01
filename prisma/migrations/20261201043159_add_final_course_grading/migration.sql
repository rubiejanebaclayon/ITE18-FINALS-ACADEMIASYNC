-- CreateEnum
CREATE TYPE "FinalGradeStatus" AS ENUM ('INC', 'GRADED');

-- AlterEnum
ALTER TYPE "EnrollmentStatus" ADD VALUE 'WITHDRAWN';

-- AlterTable
ALTER TABLE "enrollments" ADD COLUMN     "final_grade" DECIMAL(3,2),
ADD COLUMN     "final_grade_status" "FinalGradeStatus",
ADD COLUMN     "grade_remarks" TEXT,
ADD COLUMN     "graded_at" TIMESTAMPTZ,
ADD COLUMN     "graded_by_id" INTEGER;

-- AddForeignKey
ALTER TABLE "enrollments" ADD CONSTRAINT "enrollments_graded_by_id_fkey" FOREIGN KEY ("graded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
