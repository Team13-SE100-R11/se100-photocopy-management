import { describe, expect, it } from "vitest";
import type { ManagedPrinter } from "../dto/printer";
import type { QueueEntryDetail } from "../dto/queue";
import { dueInfo } from "./queue-mock";
import { toQueueJobs } from "./live-queue";

const entry = (id: string, patch: Partial<QueueEntryDetail> = {}, doc: Partial<NonNullable<QueueEntryDetail["document"]>> = {}): QueueEntryDetail => ({
  id, orderId: id, orderCode: id, printerId: null, status: "waiting", isReprint: false, isUrgent: false, awaitingPrinter: false,
  dueAt: "2026-12-24T10:00:00Z", enqueuedAt: "2026-12-24T01:00:00Z", estimatedMinutes: 10, channel: "online", paused: false, customer: "K", completed: 0, wasted: 0,
  document: { fileId: "f", name: "a.pdf", size: "A4", gsm: 70, color: false, sides: 2, pages: 10, copies: 3, finishing: [], ...doc },
  ...patch,
});
const printer = (code: string, patch: Partial<ManagedPrinter> = {}): ManagedPrinter => ({ id: code, code, name: code, type: "photocopier", location: "", assetCode: "", state: "idle", note: "", ...patch });

describe("hàng đợi thật", () => {
  it("đơn in lại lên đầu, còn lại theo hạn giao; thời gian chờ cộng các lệnh xếp trước", () => {
    const jobs = toQueueJobs([entry("a"), entry("b", { dueAt: "2026-12-24T08:00:00Z" }), entry("c", { isReprint: true })], [printer("M1")]);
    expect(jobs.map((j) => [j.id, j.waitMinutes])).toEqual([["c", 0], ["b", 10], ["a", 20]]);
  });
  it("chỉ gợi ý máy sẵn sàng phù hợp, ưu tiên máy vừa đủ", () => {
    const ps = [printer("M1", { color: true, a3: true }), printer("M2"), printer("M3", { state: "error" })];
    const [bw] = toQueueJobs([entry("a")], ps);
    const [colorA3] = toQueueJobs([entry("a", {}, { color: true, size: "A3" })], ps);
    expect(bw.suggested).toEqual(["M2", "M1"]);
    expect(colorA3.suggested).toEqual(["M1"]);
  });
  it("hạn giao hiện theo giờ Việt Nam và cảnh báo theo giờ thật", () => {
    const [job] = toQueueJobs([entry("a")], []);
    expect(job.dueAt).toBe("24/12 17:00");
    expect(dueInfo(job, new Date("2026-12-24T09:50:00Z"))).toMatchObject({ mins: 10, level: "soon" });
    expect(dueInfo(job, new Date("2026-12-24T10:05:00Z")).level).toBe("late");
  });
});
