"use server";

import { requirePermission } from "@/lib/action-auth";
import { randomBytes } from "node:crypto";
import { getCurrentUser } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import type { IncidentSeverity } from "./dto";
import { act, dbErrorMessage, UserError } from "@/lib/action-result";

type DbProgress = {
  id: string;
  progress_code: string;
  order_id: string;
  config_id: string;
  printer_id: string;
  transferred_from_progress_id: string | null;
  planned_qty: number;
  completed_qty: number;
  wasted_qty: number;
  finishing_completed: boolean;
  status: string;
  version: number;
};

async function requireProductionActor() {
  const user = await getCurrentUser();
  if (!user || (user.role !== "staff" && user.role !== "admin")) throw new UserError("Bạn không có quyền thao tác sản xuất.");
  await requirePermission("production.manage");
  return user;
}

function progressCode() {
  const day = new Date().toISOString().slice(2, 10).replaceAll("-", "");
  return `PI-${day}-${randomBytes(3).toString("hex").toUpperCase()}`;
}

export async function startPrintProgress(input: {
  orderId: string;
  configId: string;
  queueEntryId?: string;
  printerId: string;
}) {
  return act("startPrintProgress", async () => {
    const actor = await requireProductionActor();
    const db = createAdminClient();
    const { data, error } = await db.rpc("start_print_progress", {
      p_progress_code: progressCode(),
      p_order_id: input.orderId,
      p_config_id: input.configId,
      p_queue_entry_id: input.queueEntryId ?? null,
      p_printer_id: input.printerId,
      p_actor_id: actor.id,
    });
    if (error || !data) throw new UserError(dbErrorMessage(error, "Không khởi tạo được phiên in."));
    return data as DbProgress;
  });
}

export async function savePrintProgress(input: {
  progressId: string;
  expectedVersion: number;
  completedQty: number;
  wastedQty: number;
  finishingCompleted: boolean;
  status: "pending" | "printing" | "interrupted" | "completed" | "cancelled";
  note?: string;
}) {
  return act("savePrintProgress", async () => {
    const actor = await requireProductionActor();
    if (!Number.isSafeInteger(input.expectedVersion) || input.expectedVersion < 1
        || !Number.isSafeInteger(input.completedQty) || input.completedQty < 0
        || !Number.isSafeInteger(input.wastedQty) || input.wastedQty < 0) {
      throw new UserError("Số lượng hoặc phiên bản tiến độ không hợp lệ.");
    }
    const db = createAdminClient();
    const { data, error } = await db.rpc("update_print_progress", {
      p_progress_id: input.progressId,
      p_expected_version: input.expectedVersion,
      p_completed_qty: input.completedQty,
      p_wasted_qty: input.wastedQty,
      p_finishing_completed: input.finishingCompleted,
      p_status: input.status,
      p_note: input.note?.trim() || null,
      p_actor_id: actor.id,
    });
    if (error || !data) throw new UserError(dbErrorMessage(error, "Không lưu được tiến độ in."));
    return data as DbProgress;
  });
}

const severityToDb: Record<IncidentSeverity, "critical" | "high" | "low"> = {
  critical: "critical",
  moderate: "high",
  minor: "low",
};

export async function reportPrintIncident(input: {
  incidentCode: string;
  printerId: string;
  description: string;
  severity: IncidentSeverity;
  handlingPlan?: string;
}) {
  return act("reportPrintIncident", async () => {
    const actor = await requireProductionActor();
    if (input.description.trim().length < 5) throw new UserError("Mô tả sự cố phải có ít nhất 5 ký tự.");
    const db = createAdminClient();
    const { data, error } = await db.rpc("create_print_incident", {
      p_incident_code: input.incidentCode,
      p_printer_id: input.printerId,
      p_description: input.description.trim(),
      p_reported_by: actor.id,
      p_severity: severityToDb[input.severity],
      p_handling_plan: input.handlingPlan?.trim() || null,
    });
    if (error || !data) throw new UserError(dbErrorMessage(error, "Không ghi được sự cố máy in."));
    return data;
  });
}

export async function resolvePrintIncident(input: {
  incidentId: string;
  expectedVersion: number;
  handlingPlan?: string;
  resolution: string;
}) {
  return act("resolvePrintIncident", async () => {
    const actor = await requireProductionActor();
    if (input.resolution.trim().length < 5) throw new UserError("Kết quả xử lý phải có ít nhất 5 ký tự.");
    const db = createAdminClient();
    const { data, error } = await db.rpc("resolve_print_incident", {
      p_incident_id: input.incidentId,
      p_expected_version: input.expectedVersion,
      p_actor_id: actor.id,
      p_handling_plan: input.handlingPlan?.trim() || null,
      p_resolution: input.resolution.trim(),
    });
    if (error || !data) throw new UserError(dbErrorMessage(error, "Không đóng được sự cố."));
    return data;
  });
}

export async function transferPrintProgress(input: {
  progressId: string;
  expectedVersion: number;
  targetPrinterId: string;
  note?: string;
}) {
  return act("transferPrintProgress", async () => {
    const actor = await requireProductionActor();
    const db = createAdminClient();
    const { data, error } = await db.rpc("transfer_print_progress", {
      p_progress_id: input.progressId,
      p_expected_version: input.expectedVersion,
      p_target_printer_id: input.targetPrinterId,
      p_progress_code: progressCode(),
      p_actor_id: actor.id,
      p_note: input.note?.trim() || null,
    });
    if (error || !data) throw new UserError(dbErrorMessage(error, "Không chuyển được phiên in sang máy khác."));
    return data as DbProgress;
  });
}
