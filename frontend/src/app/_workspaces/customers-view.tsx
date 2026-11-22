import { Suspense } from "react";
import { CustomerDirectory } from "@/modules/accounts/components";

async function Directory({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams;
  const initialQuery = typeof q === "string" ? q : "";
  // key để ô tìm kiếm khởi tạo lại khi người dùng tìm tiếp từ thanh trên cùng
  return <CustomerDirectory key={initialQuery} initialQuery={initialQuery} />;
}

/** Trang khách hàng dùng chung cho admin và staff; searchParams phải nằm trong <Suspense>. */
export function CustomersView({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  return (
    <Suspense fallback={<p className="text-sm text-muted-foreground">Đang tải danh sách khách hàng…</p>}>
      <Directory searchParams={searchParams} />
    </Suspense>
  );
}
