import type { Result } from "@/lib/service-result";
import type {
  AccountView,
  CreateEmployeeInput,
  CustomerProfileView,
  RoleCode,
  SubmitClaimInput,
} from "../dto/contracts";

/** Tài khoản nhân viên, khóa/mở khóa, phân quyền (#58–#60) */
export interface AccountService {
  getCurrent(): Promise<Result<AccountView | null>>;
  createEmployee(input: CreateEmployeeInput): Promise<Result<AccountView>>;
  setActive(accountId: string, active: boolean, reason?: string): Promise<Result<AccountView>>;
  hasPermission(role: RoleCode, permissionCode: string): Promise<boolean>;
}

/** Khách hàng, liên kết khách vãng lai sau xác minh OTP, khiếu nại (#61, #62, #113–#116) */
export interface CustomerService {
  getProfile(customerId: string): Promise<Result<CustomerProfileView>>;
  linkGuestHistory(phone: string, otpToken: string): Promise<Result<{ linkedOrders: number }>>;
  submitClaim(input: SubmitClaimInput): Promise<Result<{ claimId: string }>>;
}

export interface AccountRepository {
  findByAuthUserId(authUserId: string): Promise<AccountView | null>;
}
