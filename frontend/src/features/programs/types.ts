export interface Course {
  id: string;
  name: string;
  fee: number;
  updatedAt: string;
}

export interface Program {
  id: string;
  name: string;
  createdAt: string;
  courses: Course[];
}

export interface CreateProgramCourseInput {
  name: string;
  fee: number;
}

export interface CreateProgramPayload {
  name: string;
  batch?: string;
  courses: CreateProgramCourseInput[];
}

export interface UpdateCourseFeePayload {
  fee: number;
}
