import type { Course } from '../programs/types';

export interface CoursePreviewLine {
  courseId: string;
  courseName: string;
  fee: number;
  discount: number;
  payable: number;
}

export interface AdmissionFeePreview {
  totalFee: number;
  totalDiscount: number;
  totalPayable: number;
  courses: CoursePreviewLine[];
}

/**
 * Computes exact integer-scaled fee preview matching backend MidpointAwayFromZero
 * and Largest Remainder course allocation without IEEE-754 floating-point drift.
 */
export function calculateFeePreview(
  selectedCourses: Course[],
  discountPercent: number,
): AdmissionFeePreview {
  if (selectedCourses.length === 0) {
    return { totalFee: 0, totalDiscount: 0, totalPayable: 0, courses: [] };
  }

  // Convert discountPercent (max 2 decimals) to integer basis points (0..10000).
  const basisPoints = Math.round(discountPercent * 100);
  const totalFee = selectedCourses.reduce((sum, c) => sum + c.fee, 0);

  // MidpointAwayFromZero for non-negative integers: floor((2 * totalFee * bp + 10000) / 20000)
  const totalDiscount = Math.floor((2 * totalFee * basisPoints + 10000) / 20000);
  const totalPayable = totalFee - totalDiscount;

  const working = selectedCourses.map((course) => {
    const numerator = course.fee * basisPoints;
    const floored = Math.floor(numerator / 10000);
    const remainderNumerator = numerator % 10000;
    return { course, floored, remainderNumerator };
  });

  const flooredSum = working.reduce((sum, item) => sum + item.floored, 0);
  const remainderToDistribute = totalDiscount - flooredSum;

  const remainderCourseIds = new Set(
    [...working]
      .sort((a, b) => {
        if (b.remainderNumerator !== a.remainderNumerator) {
          return b.remainderNumerator - a.remainderNumerator;
        }
        return a.course.id.localeCompare(b.course.id);
      })
      .slice(0, remainderToDistribute)
      .map((item) => item.course.id),
  );

  const courses: CoursePreviewLine[] = working.map(({ course, floored }) => {
    const discount = floored + (remainderCourseIds.has(course.id) ? 1 : 0);
    return {
      courseId: course.id,
      courseName: course.name,
      fee: course.fee,
      discount,
      payable: course.fee - discount,
    };
  });

  return { totalFee, totalDiscount, totalPayable, courses };
}
