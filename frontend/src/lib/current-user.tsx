"use client";

import { createContext, useContext, type ReactNode } from "react";

const CurrentUserContext = createContext("Nhân viên");

/** Tên người đang đăng nhập, do khung trang nhân viên/quản trị cung cấp */
export function CurrentUserProvider({ name, children }: { name: string; children: ReactNode }) {
  return <CurrentUserContext value={name}>{children}</CurrentUserContext>;
}

export const useCurrentUserName = () => useContext(CurrentUserContext);
