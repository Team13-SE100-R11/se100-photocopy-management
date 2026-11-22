import type { Metadata } from "next";
import { CustomersView } from "../../_workspaces/customers-view";

export const metadata: Metadata = {
  title: "Khách hàng – PrintFlow",
};

export default function StaffCustomersPage({ searchParams }: PageProps<"/staff/customers">) {
  return <CustomersView searchParams={searchParams} />;
}
