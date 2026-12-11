export interface AdmittedCourseBreakdown {
  courseId: string;
  courseName: string;
  fee: number;
  discount: number;
  payable: number;
}

export interface AdmitStudentPayload {
  branchId: string;
  name: string;
  mobile: string;
  programId: string;
  courseIds: string[];
  discountPercent: number;
}

export interface StudentAdmissionResult {
  id: string;
  branchId: string;
  branchName: string;
  programId: string;
  programName: string;
  name: string;
  mobile: string;
  discountPercent: number;
  totalFee: number;
  totalDiscount: number;
  totalPayable: number;
  totalPaid: number;
  due: number;
  admittedAt: string;
  courses: AdmittedCourseBreakdown[];
}
