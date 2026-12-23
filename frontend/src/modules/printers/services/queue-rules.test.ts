import { describe, expect, it } from "vitest";
import type { PrinterView, QueueEntryView } from "../dto/contracts";
import { compareQueueEntries, dueLevel, estimateWaitMinutes, sortQueue, suggestPrinters } from "./queue-rules";

const entry = (over: Partial<QueueEntryView>): QueueEntryView => ({
  id: "e",
  orderId: "o",
  orderCode: "DH0001",
  printerId: null,
  status: "waiting",
  isReprint: false,
  isUrgent: false,
  awaitingPrinter: false,
  dueAt: "2026-12-22T12:00:00Z",
  enqueuedAt: "2026-12-22T08:00:00Z",
  estimatedMinutes: 10,
  ...over,
});

const printer = (over: Partial<PrinterView>): PrinterView => ({
  id: "p",
  code: "MAY01",
  name: "Máy",
  status: "ready",
  supportsColor: false,
  supportsA3: false,
  ...over,
});

describe("sắp thứ tự hàng đợi (#86)", () => {
  it("hạn giao sớm đứng trước", () => {
    const a = entry({ id: "a", dueAt: "2026-12-22T15:00:00Z" });
    const b = entry({ id: "b", dueAt: "2026-12-22T11:00:00Z" });
    expect(sortQueue([a, b]).map((e) => e.id)).toEqual(["b", "a"]);
  });
  it("hạn bằng nhau thì tạo sớm trước, rồi đến mã đơn", () => {
    const a = entry({ id: "a", enqueuedAt: "2026-12-22T09:00:00Z", orderCode: "DH0002" });
    const b = entry({ id: "b", enqueuedAt: "2026-12-22T08:00:00Z", orderCode: "DH0003" });
    const c = entry({ id: "c", enqueuedAt: "2026-12-22T08:00:00Z", orderCode: "DH0001" });
    expect(sortQueue([a, b, c]).map((e) => e.id)).toEqual(["c", "b", "a"]);
  });
  it("đơn in lại và đơn chờ máy lên đầu dù hạn muộn hơn", () => {
    const late = entry({ id: "reprint", isReprint: true, dueAt: "2026-12-23T12:00:00Z" });
    const waiting = entry({ id: "wait", awaitingPrinter: true, dueAt: "2026-12-23T13:00:00Z" });
    const normal = entry({ id: "normal", dueAt: "2026-12-22T09:00:00Z" });
    expect(sortQueue([normal, waiting, late]).map((e) => e.id)).toEqual(["reprint", "wait", "normal"]);
  });
  it("không có hạn giao thì xếp sau đơn có hạn", () => {
    const none = entry({ id: "none", dueAt: null });
    const has = entry({ id: "has" });
    expect(compareQueueEntries(has, none)).toBeLessThan(0);
  });
  it("không làm thay đổi mảng gốc", () => {
    const arr = [entry({ id: "a", dueAt: "2026-12-22T15:00:00Z" }), entry({ id: "b", dueAt: "2026-12-22T11:00:00Z" })];
    sortQueue(arr);
    expect(arr[0].id).toBe("a");
  });
});

describe("gợi ý máy (#87)", () => {
  const mono = printer({ id: "mono", code: "MAY01" });
  const color = printer({ id: "color", code: "MAY02", supportsColor: true });
  const colorA3 = printer({ id: "colorA3", code: "MAY03", supportsColor: true, supportsA3: true });
  const busy = printer({ id: "busy", code: "MAY04", status: "busy" });

  it("chỉ gợi ý máy Sẵn sàng", () => {
    expect(suggestPrinters({ color: false, a3: false }, [busy, mono]).map((p) => p.id)).toEqual(["mono"]);
  });
  it("việc màu loại máy trắng đen", () => {
    expect(suggestPrinters({ color: true, a3: false }, [mono, color]).map((p) => p.id)).toEqual(["color"]);
  });
  it("việc A3 loại máy không có A3", () => {
    expect(suggestPrinters({ color: false, a3: true }, [mono, color, colorA3]).map((p) => p.id)).toEqual(["colorA3"]);
  });
  it("việc trắng đen ưu tiên máy đen trắng, để máy màu cho việc cần màu", () => {
    expect(suggestPrinters({ color: false, a3: false }, [colorA3, color, mono]).map((p) => p.id)).toEqual([
      "mono",
      "color",
      "colorA3",
    ]);
  });
  it("không có máy phù hợp thì trả rỗng", () => {
    expect(suggestPrinters({ color: true, a3: true }, [mono, color])).toEqual([]);
  });
});

describe("ước tính thời gian chờ (#88)", () => {
  const printers = [printer({ id: "p1" }), printer({ id: "p2", status: "busy" }), printer({ id: "p3", status: "incident" })];
  it("cộng thời gian các đơn xếp trước, chia cho số máy hoạt động", () => {
    const entries = [
      entry({ id: "a", dueAt: "2026-12-22T09:00:00Z", estimatedMinutes: 30 }),
      entry({ id: "b", dueAt: "2026-12-22T10:00:00Z", estimatedMinutes: 25 }),
      entry({ id: "c", dueAt: "2026-12-22T11:00:00Z", estimatedMinutes: 20 }),
    ];
    // Trước c có a (30) + b (25) = 55 phút; 2 máy hoạt động → 28 phút
    expect(estimateWaitMinutes("c", entries, printers)).toBe(28);
    expect(estimateWaitMinutes("a", entries, printers)).toBe(0);
  });
  it("đơn in lại chen lên đầu làm các đơn sau chờ lâu hơn", () => {
    const entries = [
      entry({ id: "a", estimatedMinutes: 30 }),
      entry({ id: "r", isReprint: true, estimatedMinutes: 20, dueAt: "2026-12-23T00:00:00Z" }),
    ];
    expect(estimateWaitMinutes("a", entries, printers)).toBe(10);
  });
  it("trả null khi không có máy hoạt động hoặc không thấy đơn", () => {
    expect(estimateWaitMinutes("a", [entry({ id: "a" })], [printer({ status: "offline" })])).toBeNull();
    expect(estimateWaitMinutes("zzz", [entry({ id: "a" })], printers)).toBeNull();
  });
  it("bỏ qua đơn đang in", () => {
    const entries = [entry({ id: "p", status: "printing", estimatedMinutes: 99 }), entry({ id: "a" })];
    expect(estimateWaitMinutes("a", entries, printers)).toBe(0);
  });
});

describe("cảnh báo sắp trễ", () => {
  const now = new Date("2026-12-22T10:00:00Z");
  it("quá hạn là late", () => expect(dueLevel("2026-12-22T09:59:00Z", now).level).toBe("late"));
  it("còn đến 15 phút là soon", () => {
    expect(dueLevel("2026-12-22T10:15:00Z", now).level).toBe("soon");
    expect(dueLevel("2026-12-22T10:00:00Z", now).level).toBe("soon");
  });
  it("còn hơn 15 phút là ok", () => expect(dueLevel("2026-12-22T10:16:00Z", now).level).toBe("ok"));
});
