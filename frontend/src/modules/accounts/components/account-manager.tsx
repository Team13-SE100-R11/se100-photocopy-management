"use client";

import { useConfirm } from "@/components/confirm-dialog";
import { AlertTriangle, KeyRound, Lock, Plus, ShieldCheck, Unlock, UserCog, UserPlus } from "lucide-react";
import { useState } from "react";
import { PageHero } from "@/components/layout/page-hero";
import { Field, Notice, Panel, Pill, Table, Tabs, btnDanger, btnPrimary, btnSoft, inputCls, rowCls } from "@/components/ui-kit";
import { cn } from "@/lib/utils";
import { createEmployeeAccount, resetEmployeePassword, saveRolePermissionMatrix, setEmployeeAccountActive, type ManagedEmployeeAccount } from "../actions";
import { unwrap } from "@/lib/action-result";

type RoleName = "Admin" | "Nhân viên" | "Khách hàng";

type StaffAccount = ManagedEmployeeAccount;

/** Tài khoản đang đăng nhập: không được tự khóa chính mình */
const CURRENT_USER = "chutiem";

const initialAccounts: StaffAccount[] = [
  { id: "a1", fullName: "Phạm Minh Quân", phone: "0909 111 222", username: "chutiem", role: "Admin", active: true, hasActivity: true },
  { id: "a2", fullName: "Lê Văn Hùng", phone: "0987 654 321", username: "nhanvien01", role: "Nhân viên", active: true, hasActivity: true },
  { id: "a3", fullName: "Ngô Thu Hà", phone: "0903 444 555", username: "nhanvien02", role: "Nhân viên", active: true, hasActivity: true },
  { id: "a4", fullName: "Đỗ Thị Thảo", phone: "0905 888 999", username: "nhanvien03", role: "Nhân viên", active: false, hasActivity: true },
];

const permissions = [
  "Xem bảng giá",
  "Thiết lập bảng giá",
  "Tạo đơn tại quầy",
  "Kiểm tra và xác nhận đơn",
  "Thu tiền và xuất hóa đơn",
  "Duyệt hoàn tiền trên 50.000đ",
  "Quản lý hàng đợi và máy in",
  "Quản lý kho vật tư",
  "Xem báo cáo và chốt kỳ",
  "Thiết lập chính sách",
  "Quản lý tài khoản",
  "Phân quyền",
] as const;

type Perm = (typeof permissions)[number];

const initialMatrix: Record<RoleName, Perm[]> = {
  "Admin": [...permissions],
  "Nhân viên": ["Xem bảng giá", "Tạo đơn tại quầy", "Kiểm tra và xác nhận đơn", "Thu tiền và xuất hóa đơn", "Quản lý hàng đợi và máy in", "Quản lý kho vật tư"],
  "Khách hàng": ["Xem bảng giá"],
};

const roles: RoleName[] = ["Admin", "Nhân viên", "Khách hàng"];

/** Thêm tài khoản nhân viên, khóa tài khoản và phân quyền (4.1.3, 4.1.4, 4.1.6). */
export function AccountManager({ initialAccounts: liveAccounts, initialPermissionMatrix, currentUserId, live }: { initialAccounts: ManagedEmployeeAccount[]; initialPermissionMatrix: Record<string, string[]>; currentUserId?: string; live: boolean }) {
  const [tab, setTab] = useState<"accounts" | "perms">("accounts");
  const [accounts, setAccounts] = useState(live ? liveAccounts : initialAccounts);
  const [matrix, setMatrix] = useState(() => live ? {
    Admin: initialPermissionMatrix.Admin ?? [],
    "Nhân viên": initialPermissionMatrix["Nhân viên"] ?? [],
    "Khách hàng": initialPermissionMatrix["Khách hàng"] ?? [],
  } as Record<RoleName, Perm[]> : initialMatrix);
  const [dirty, setDirty] = useState(false);
  const [adding, setAdding] = useState(false);
  const [form, setForm] = useState({ fullName: "", phone: "", username: "", role: "Nhân viên" as StaffAccount["role"], password: "" });
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; tone: "success" | "error" | "warn" } | null>(null);

  const submit = async () => {
    if (!form.fullName.trim() || !form.phone.trim() || !form.username.trim() || form.password.length < 8) {
      setFormError("Cần nhập đủ họ tên, số điện thoại, tên đăng nhập và mật khẩu (tối thiểu 8 ký tự).");
      return;
    }
    if (accounts.some((a) => a.username.toLowerCase() === form.username.trim().toLowerCase())) {
      setFormError("Tên đăng nhập đã tồn tại, vui lòng nhập tên khác.");
      return;
    }
    if (live) {
      try {
        const created = await unwrap(createEmployeeAccount(form));
        setAccounts((as) => [...as, created]);
      } catch (error) {
        setFormError(error instanceof Error ? error.message : "Không thể tạo tài khoản nhân viên.");
        return;
      }
    } else {
      setAccounts((as) => [...as, { id: `a${Date.now()}`, fullName: form.fullName.trim(), phone: form.phone.trim(), username: form.username.trim(), role: form.role, active: true, hasActivity: false }]);
    }
    setMessage({ text: `Đã thêm tài khoản ${form.username.trim()}.`, tone: "success" });
    setForm({ fullName: "", phone: "", username: "", role: "Nhân viên", password: "" });
    setFormError(null);
    setAdding(false);
  };

  const toggleActive = async (a: StaffAccount) => {
    if ((live ? a.id === currentUserId : a.username === CURRENT_USER) && a.active) {
      setMessage({ text: "Không thể khóa chính tài khoản đang đăng nhập.", tone: "error" });
      setConfirmId(null);
      return;
    }
    if (live) {
      try {
        await unwrap(setEmployeeAccountActive(a.id, !a.active));
      } catch (error) {
        setMessage({ text: error instanceof Error ? error.message : "Không cập nhật được tài khoản.", tone: "error" });
        setConfirmId(null);
        return;
      }
    }
    setAccounts((as) => as.map((x) => (x.id === a.id ? { ...x, active: !x.active } : x)));
    setMessage({ text: a.active ? `Đã khóa tài khoản ${a.username}, tài khoản này không thể đăng nhập.` : `Đã mở khóa tài khoản ${a.username}.`, tone: "success" });
    setConfirmId(null);
  };

  const resetPassword = async (account: StaffAccount) => {
    try {
      const temporaryPassword = await unwrap(resetEmployeePassword(account.id));
      setMessage({ text: `Mật khẩu tạm của ${account.username}: ${temporaryPassword}. Hãy gửi an toàn cho nhân viên.`, tone: "warn" });
    } catch (error) {
      setMessage({ text: error instanceof Error ? error.message : "Không cấp lại được mật khẩu.", tone: "error" });
    }
  };

  const togglePerm = (role: RoleName, perm: Perm) => {
    // Vai trò Admin luôn giữ quyền Phân quyền
    if (role === "Admin" && perm === "Phân quyền") {
      setMessage({ text: "Không thể bỏ quyền Phân quyền của Admin.", tone: "error" });
      return;
    }
    setMatrix((m) => ({ ...m, [role]: m[role].includes(perm) ? m[role].filter((p) => p !== perm) : [...m[role], perm] }));
    setDirty(true);
    setMessage(null);
  };

  const [confirmNode, ask] = useConfirm();
  return (
    <>
      {confirmNode}
      <PageHero
        icon={UserCog}
        eyebrow="Quản lý tài khoản • Chỉ Admin"
        title="Tài khoản & Phân quyền"
        description="Thêm tài khoản nhân viên, khóa tài khoản nghỉ việc và thiết lập quyền cho từng vai trò."
        actions={
          tab === "accounts" ? (
            <button type="button" onClick={() => setAdding((v) => !v)} className={btnPrimary}>
              <UserPlus className="size-4" />
              Thêm nhân viên
            </button>
          ) : undefined
        }
      />

      <Tabs
        label="Quản lý tài khoản"
        value={tab}
        onChange={setTab}
        tabs={[
          { id: "accounts", label: "Tài khoản nhân viên", icon: UserCog },
          { id: "perms", label: "Phân quyền theo vai trò", icon: ShieldCheck },
        ]}
      />

      {message && <Notice tone={message.tone}>{message.text}</Notice>}

      {tab === "accounts" ? (
        <>
          {adding && (
            <Panel icon={Plus} title="Thêm tài khoản nhân viên">
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Field label="Họ tên" htmlFor="ac-name"><input id="ac-name" value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} className={inputCls} /></Field>
                <Field label="Số điện thoại" htmlFor="ac-phone"><input id="ac-phone" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inputCls} /></Field>
                <Field label="Tên đăng nhập" htmlFor="ac-user"><input id="ac-user" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} className={inputCls} /></Field>
                <Field label="Vai trò" htmlFor="ac-role">
                  <select id="ac-role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as StaffAccount["role"] })} className={inputCls}>
                    <option>Nhân viên</option>
                    <option>Admin</option>
                  </select>
                </Field>
                <Field label="Mật khẩu ban đầu" htmlFor="ac-pass" hint="Tối thiểu 8 ký tự."><input id="ac-pass" type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={inputCls} /></Field>
              </div>
              {formError && <p role="alert" className="mt-3 flex items-center gap-2 text-sm font-medium text-red-700"><AlertTriangle className="size-4" />{formError}</p>}
              <div className="mt-4 flex gap-2">
                <button type="button" onClick={submit} className={btnPrimary}>Lưu tài khoản</button>
                <button type="button" onClick={() => { setAdding(false); setFormError(null); }} className={btnSoft}>Hủy</button>
              </div>
            </Panel>
          )}

          <Panel title="Danh sách tài khoản" description="Tài khoản đã phát sinh đơn hoặc giao dịch không được xóa, chỉ được khóa để giữ lịch sử.">
            <Table head={[{ label: "Nhân viên" }, { label: "Tên đăng nhập" }, { label: "Vai trò" }, { label: "Trạng thái" }, { label: "Thao tác", right: true }]}>
              {accounts.map((a) => (
                <tr key={a.id} className={rowCls}>
                  <td className="px-3 py-3">
                    <p className="font-medium">{a.fullName}</p>
                    <p className="text-xs text-muted-foreground">{a.phone}</p>
                  </td>
                  <td className="px-3 py-3 font-mono text-xs">{a.username}{a.username === CURRENT_USER && <span className="ml-2 font-sans text-[11px] text-primary">(bạn)</span>}</td>
                  <td className="px-3 py-3"><Pill tone={a.role === "Admin" ? "blue" : "gray"}>{a.role}</Pill></td>
                  <td className="px-3 py-3"><Pill tone={a.active ? "green" : "red"}>{a.active ? "Đang hoạt động" : "Đã khóa"}</Pill></td>
                  <td className="px-3 py-3">
                    <div className="flex justify-end gap-2">
                      {confirmId === a.id ? (
                        <>
                          <span className="self-center text-xs text-muted-foreground">{a.active ? "Khóa tài khoản này?" : "Mở khóa?"}</span>
                          <button type="button" onClick={() => toggleActive(a)} className={a.active ? btnDanger : btnSoft}>Xác nhận</button>
                          <button type="button" onClick={() => setConfirmId(null)} className={btnSoft}>Hủy</button>
                        </>
                      ) : (
                        <>
                          {live && <button type="button" onClick={() => void resetPassword(a)} className={btnSoft}><KeyRound className="size-3.5" />Cấp lại mật khẩu</button>}
                          <button type="button" onClick={() => setConfirmId(a.id)} className={a.active ? btnDanger : btnSoft}>
                            {a.active ? <Lock className="size-3.5" /> : <Unlock className="size-3.5" />}
                            {a.active ? "Khóa" : "Mở khóa"}
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </Table>
          </Panel>
        </>
      ) : (
        <Panel
          icon={KeyRound}
          title="Quyền của từng vai trò"
          description="Nhân viên chỉ được xem giá, chỉ Admin được sửa giá. Thay đổi có hiệu lực từ lần đăng nhập tiếp theo."
          actions={
            <button type="button" disabled={!dirty} onClick={() => ask({
              title: "Lưu phân quyền?",
              lines: ["Quyền mới áp dụng cho mọi tài khoản thuộc vai trò đã sửa.", "Có hiệu lực từ lần đăng nhập tiếp theo của người dùng."],
              confirmLabel: "Lưu phân quyền",
              onConfirm: async () => {
                try {
                  if (live) await unwrap(saveRolePermissionMatrix(matrix));
                  setDirty(false);
                  setMessage({ text: "Đã lưu phân quyền. Có hiệu lực từ lần đăng nhập tiếp theo của người dùng.", tone: "success" });
                } catch (error) {
                  setMessage({ text: error instanceof Error ? error.message : "Không lưu được phân quyền.", tone: "error" });
                }
              },
            })} className={btnPrimary}>
              Lưu phân quyền
            </button>
          }
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-sm">
              <thead>
                <tr className="bg-primary/5 text-xs tracking-wider text-muted-foreground uppercase">
                  <th className="rounded-l-lg px-3 py-3 text-left font-semibold">Quyền</th>
                  {roles.map((r, i) => (
                    <th key={r} className={cn("px-3 py-3 text-center font-semibold", i === roles.length - 1 && "rounded-r-lg")}>{r}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {permissions.map((p) => (
                  <tr key={p} className={rowCls}>
                    <th scope="row" className="px-3 py-2.5 text-left font-medium">{p}</th>
                    {roles.map((r) => {
                      const on = matrix[r].includes(p);
                      const locked = r === "Admin" && p === "Phân quyền";
                      return (
                        <td key={r} className="px-3 py-2.5 text-center">
                          <input
                            type="checkbox"
                            aria-label={`${r}: ${p}`}
                            checked={on}
                            onChange={() => togglePerm(r, p)}
                            className={cn("size-4 accent-[var(--primary)]", locked && "cursor-not-allowed opacity-60")}
                          />
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      )}
    </>
  );
}
