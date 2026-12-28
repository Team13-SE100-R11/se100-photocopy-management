import type { Metadata } from "next";
import { CustomersView } from "../../_workspaces/customers-view";

export const metadata: Metadata = {
  title: "Khách hàng – Printora",
};

export default function CustomersPage({ searchParams }: PageProps<"/admin/customers">) {
  return <CustomersView searchParams={searchParams} />;
}
