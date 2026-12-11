export interface Branch {
  id: string;
  code: string;
  name: string;
  createdAt: string;
}

export interface CreateBranchPayload {
  name: string;
  code?: string;
}
