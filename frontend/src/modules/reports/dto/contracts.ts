// DTO hợp đồng của phân hệ reports (docs/data/reports.md).
export interface PolicyRuleView {
  ruleKey: string;
  valueType: "money" | "percent" | "int" | "hours" | "days" | "minutes" | "bool";
  value: number;
}

export interface PolicyView {
  id: string;
  code: string;
  status: "draft" | "active" | "retired";
  effectiveFrom: string | null;
  rules: PolicyRuleView[];
}

export interface RevenueReportInput {
  from: string;
  to: string;
  groupBy: "day" | "month";
}

export interface RevenuePoint {
  period: string;
  orders: number;
  revenue: number;
}
