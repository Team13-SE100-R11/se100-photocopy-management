// DTO hợp đồng của phân hệ accounts (docs/data/accounts.md).
export type RoleCode = "admin" | "staff" | "customer";

export interface AccountView {
  id: string;
  username: string;
  email: string | null;
  role: RoleCode;
  isActive: boolean;
}

export interface CreateEmployeeInput {
  username: string;
  email: string;
  fullName: string;
  phone: string;
  position?: string;
}

export interface CustomerProfileView {
  id: string;
  customerCode: string;
  customerName: string;
  phone: string;
  isGuest: boolean;
  noShowCount: number;
  isPrepayRequired: boolean;
}

export interface SubmitClaimInput {
  orderId: string;
  configId?: string;
  description: string;
}
