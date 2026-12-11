export interface StudentListItem {
  id: string;
  name: string;
  mobile: string;
  branchId: string;
  branchName: string;
  programId: string;
  programName: string;
  totalPayable: number;
  totalPaid: number;
  due: number;
  admittedAt: string;
}
