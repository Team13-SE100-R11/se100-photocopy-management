"use client";

import { ArrowDownLeft, ArrowUpRight, CheckCircle2, Headset, Inbox, Plus, Send } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { PageHero } from "@/components/layout/page-hero";
import { EmptyState, Field, Notice, Panel, Pill, Tabs, btnPrimary, btnSoft, inputCls } from "@/components/ui-kit";
import { cn } from "@/lib/utils";
import { useCurrentUserName } from "@/lib/current-user";
import { isLive } from "@/lib/mock-config";
import { createStaffCareRequest, listCareRequestsForStaff, replyToCareRequest, updateStaffCareRequest } from "../care-actions";
import {
  getServerRequests,
  getWebRequests,
  saveWebRequests,
  loadStaffRequests,
  saveStaffRequests,
  subscribeRequests,
  type CareChannel,
  type CareRequest,
  type CareStatus,
} from "../services/care-store";
import { subscribeCare } from "../services/live-care-channel";
import { createNotificationOnce } from "@/modules/delivery/services";
import { unwrap } from "@/lib/action-result";

export const careSeed: CareRequest[] = [
  {
    id: "YC-2405-004", customer: "Nguyễn Đức Huy", phone: "0933 222 111", order: "DH-250524-085", channel: "Tại quầy", content: "Muốn đổi đóng lò xo sang đóng gáy keo cho luận văn.", status: "processing", assignedTo: "Ngô Thu Hà", createdAt: "24/05 09:40",
    interactions: [
      { id: "a", time: "24/05 09:40", actor: "Ngô Thu Hà", direction: "in", content: "Khách hỏi đổi lò xo sang gáy keo cho 3 cuốn." },
      { id: "b", time: "24/05 09:55", actor: "Ngô Thu Hà", direction: "out", content: "Báo thêm 5.000đ/cuốn, khách đồng ý, chờ cập nhật đơn." },
    ],
  },
  {
    id: "YC-2405-003", customer: "Trần Thị Mai", phone: "0912 345 678", order: "DH-250523-014", channel: "Điện thoại", content: "Hỏi tiến độ tài liệu ôn thi và giờ có thể đến lấy.", status: "new", createdAt: "24/05 11:05",
    interactions: [{ id: "a", time: "24/05 11:05", actor: "Trần Thị Mai", direction: "in", content: "Hỏi tiến độ tài liệu, muốn lấy trước 16:00." }],
  },
  {
    id: "YC-2405-002", customer: "Lê Quốc Bảo", phone: "0905 112 233", channel: "Web", content: "Hỏi giá in màu A3 cho poster câu lạc bộ.", status: "closed", assignedTo: "Lê Văn Hùng", createdAt: "23/05 15:20",
    resolution: "Đã báo giá 4.000đ/trang A3 màu.",
    interactions: [
      { id: "a", time: "23/05 15:20", actor: "Lê Quốc Bảo", direction: "in", content: "Hỏi giá in màu A3 cho poster câu lạc bộ." },
      { id: "b", time: "23/05 16:05", actor: "Lê Văn Hùng", direction: "out", content: "In màu A3 4.000đ/trang, giấy bìa thêm 500đ/trang." },
    ],
  },
];

const statusMeta: Record<CareStatus, { label: string; tone: "red" | "amber" | "green" }> = {
  new: { label: "Mới", tone: "red" },
  processing: { label: "Đang xử lý", tone: "amber" },
  closed: { label: "Đã đóng", tone: "green" },
};

const pad = (n: number) => String(n).padStart(2, "0");
const nowStamp = () => {
  const d = new Date();
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

/** Nhân viên ghi nhận, xử lý và đóng yêu cầu hỗ trợ của khách (4.9.2); yêu cầu từ web tự chuyển về đây (4.9.3). */
export function CareWorkspace() {
  const live = isLive("accounts");
  const actor = useCurrentUserName();
  const web = useSyncExternalStore(subscribeRequests, getWebRequests, getServerRequests);
  const [local, setLocal] = useState<CareRequest[]>(() => loadStaffRequests(careSeed));
  const [remote, setRemote] = useState<CareRequest[]>([]);
  const [loading, setLoading] = useState(live);
  const [filter, setFilter] = useState<"all" | CareStatus>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [message, setMessage] = useState<{ text: string; tone: "success" | "warn" | "error" } | null>(null);
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ customer: "", phone: "", order: "", channel: "Tại quầy" as CareChannel, content: "" });
  const [reply, setReply] = useState({ direction: "out" as "in" | "out", content: "" });
  const [resolution, setResolution] = useState("");

  useEffect(() => saveStaffRequests(local), [local]);

  const latestLoad = useRef(0);
  const loadedOnce = useRef(false);
  const refreshLive = useCallback(async () => {
    const load = ++latestLoad.current;
    const requests = await unwrap(listCareRequestsForStaff());
    // Lượt tải cũ về sau thì bỏ, tránh đè dữ liệu mới hơn
    if (load !== latestLoad.current) return;
    loadedOnce.current = true;
    setRemote(requests);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!live) return;
    const reload = () => {
      refreshLive().catch((cause: unknown) => {
        setLoading(false);
        // Tải ngầm lỗi thì giữ danh sách đang có và thử lại ở lượt sau
        if (!loadedOnce.current) setMessage({ text: cause instanceof Error ? cause.message : "Không tải được yêu cầu.", tone: "error" });
      });
    };
    const first = setTimeout(reload, 0);
    // Dự phòng khi kết nối Realtime bị ngắt
    const every = setInterval(reload, 60_000);
    const unsubscribe = subscribeCare(reload);
    return () => {
      clearTimeout(first);
      clearInterval(every);
      unsubscribe();
    };
  }, [live, refreshLive]);

  const all = useMemo(() => live ? remote : [...web, ...local], [live, local, remote, web]);
  const shown = all.filter((r) => filter === "all" || r.status === filter);
  const selected = all.find((r) => r.id === selectedId) ?? null;
  const newestId = all[0]?.id ?? null;
  // Mở trang thì chọn yêu cầu mới nhất. Yêu cầu đến sau chỉ hiện trong danh sách, không đổi yêu cầu đang xem để nhân viên khỏi trả lời nhầm khách.
  useEffect(() => {
    if (selectedId !== null || !newestId) return;
    const t = setTimeout(() => setSelectedId((current) => current ?? newestId), 0);
    return () => clearTimeout(t);
  }, [newestId, selectedId]);
  const drafting = useRef(false);
  useEffect(() => {
    drafting.current = Boolean(reply.content.trim() || resolution.trim());
  }, [reply.content, resolution]);
  // Next giữ trạng thái khi rời trang: bỏ chọn để lần mở sau lại chọn yêu cầu mới nhất, trừ khi đang soạn dở
  useEffect(() => () => {
    if (!drafting.current) setSelectedId(null);
  }, []);
  const newCount = all.filter((r) => r.status === "new").length;

  const update = (id: string, fn: (r: CareRequest) => CareRequest) => {
    if (web.some((r) => r.id === id)) saveWebRequests(web.map((r) => (r.id === id ? fn(r) : r)));
    else setLocal((rs) => rs.map((r) => (r.id === id ? fn(r) : r)));
  };

  const create = async () => {
    if (!form.customer.trim() || !form.phone.trim() || form.content.trim().length < (live ? 10 : 5)) {
      setMessage({ text: "Cần nhập tên khách, số điện thoại và nội dung yêu cầu.", tone: "error" });
      return;
    }
    if (live) {
      try {
        const created = await unwrap(createStaffCareRequest(form));
        setRemote((requests) => [created, ...requests]);
        setSelectedId(created.id);
        setCreating(false);
        setForm({ customer: "", phone: "", order: "", channel: "Tại quầy", content: "" });
        setMessage({ text: `Đã tạo yêu cầu ${created.id}.`, tone: "success" });
      } catch (cause) {
        setMessage({ text: cause instanceof Error ? cause.message : "Không tạo được yêu cầu.", tone: "error" });
      }
      return;
    }
    const r: CareRequest = {
      id: `YC-2405-${String(all.length + 5).padStart(3, "0")}`,
      customer: form.customer.trim(), phone: form.phone.trim(), order: form.order.trim() || undefined, channel: form.channel,
      content: form.content.trim(), status: "new", createdAt: nowStamp(),
      interactions: [{ id: "i1", time: nowStamp(), actor, direction: "in", content: form.content.trim() }],
    };
    setLocal((rs) => [r, ...rs]);
    setSelectedId(r.id);
    setCreating(false);
    setForm({ customer: "", phone: "", order: "", channel: "Tại quầy", content: "" });
    setMessage({ text: `Đã tạo yêu cầu ${r.id}.`, tone: "success" });
  };

  const addInteraction = async () => {
    if (!selected || reply.content.trim().length < 2) return;
    if (live) {
      try {
        await unwrap(replyToCareRequest({ careCode: selected.id, content: reply.content, direction: reply.direction }));
        await refreshLive();
        setReply({ ...reply, content: "" });
      } catch (cause) {
        setMessage({ text: cause instanceof Error ? cause.message : "Không lưu được phản hồi.", tone: "error" });
      }
      return;
    }
    update(selected.id, (r) => ({ ...r, interactions: [...r.interactions, { id: `i${r.interactions.length + 1}`, time: nowStamp(), actor: reply.direction === "out" ? actor : r.customer, direction: reply.direction, content: reply.content.trim() }] }));
    if (reply.direction === "out") {
      createNotificationOnce({
        eventKey: `care:${selected.id}:reply:${selected.interactions.length + 1}`,
        ownerId: selected.phone,
        phone: selected.phone,
        type: "care_reply",
        title: "Printora đã phản hồi yêu cầu hỗ trợ",
        content: `Yêu cầu ${selected.id}: ${reply.content.trim()}`,
      });
    }
    setReply({ ...reply, content: "" });
  };

  const close = async () => {
    if (!selected) return;
    if (resolution.trim().length < 5) {
      setMessage({ text: "Chưa có kết quả xử lý nên không thể đóng yêu cầu.", tone: "error" });
      return;
    }
    if (live) {
      try {
        await unwrap(updateStaffCareRequest({ careCode: selected.id, resolution: resolution.trim() }));
        await refreshLive();
      } catch (cause) {
        setMessage({ text: cause instanceof Error ? cause.message : "Không đóng được yêu cầu.", tone: "error" });
        return;
      }
    } else {
      update(selected.id, (r) => ({ ...r, status: "closed", resolution: resolution.trim(), assignedTo: r.assignedTo ?? actor }));
    }
    setMessage({ text: `Đã đóng ${selected.id} và thông báo kết quả cho khách.`, tone: "success" });
    setResolution("");
  };

  return (
    <>
      <PageHero
        icon={Headset}
        eyebrow="Quản lý khách hàng • Yêu cầu hỗ trợ"
        title="Hỗ trợ khách hàng"
        description="Tiếp nhận câu hỏi, phản ánh của khách tại quầy, qua điện thoại hoặc web và lưu lại quá trình xử lý."
        actions={
          <button type="button" onClick={() => setCreating((v) => !v)} className={btnPrimary}>
            <Plus className="size-4" />
            Ghi nhận
          </button>
        }
      />

      {message && <Notice tone={message.tone}>{message.text}</Notice>}

      {loading && <p role="status" className="rounded-xl bg-muted p-4 text-sm text-muted-foreground">Đang tải yêu cầu hỗ trợ…</p>}

      {creating && (
        <Panel icon={Plus} title="Tạo yêu cầu hỗ trợ">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Khách hàng" htmlFor="cr-name"><input id="cr-name" value={form.customer} onChange={(e) => setForm({ ...form, customer: e.target.value })} className={inputCls} /></Field>
            <Field label="Số điện thoại" htmlFor="cr-phone"><input id="cr-phone" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} className={inputCls} /></Field>
            <Field label="Đơn liên quan (nếu có)" htmlFor="cr-order"><input id="cr-order" placeholder="DH-250524-012" value={form.order} onChange={(e) => setForm({ ...form, order: e.target.value })} className={inputCls} /></Field>
            <Field label="Kênh" htmlFor="cr-channel">
              <select id="cr-channel" value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value as CareChannel })} className={inputCls}>
                <option>Tại quầy</option>
                <option>Điện thoại</option>
                <option>Web</option>
              </select>
            </Field>
          </div>
          <div className="mt-4">
            <Field label="Nội dung" htmlFor="cr-content"><textarea id="cr-content" rows={3} value={form.content} onChange={(e) => setForm({ ...form, content: e.target.value })} className={cn(inputCls, "h-auto resize-none py-2")} /></Field>
          </div>
          <div className="mt-4 flex gap-2">
            <button type="button" onClick={create} className={btnPrimary}>Lưu yêu cầu</button>
            <button type="button" onClick={() => setCreating(false)} className={btnSoft}>Hủy</button>
          </div>
        </Panel>
      )}

      <Tabs
        label="Lọc theo trạng thái"
        value={filter}
        onChange={setFilter}
        tabs={[
          { id: "all", label: "Tất cả" },
          { id: "new", label: "Mới", badge: newCount },
          { id: "processing", label: "Đang xử lý" },
          { id: "closed", label: "Đã đóng" },
        ]}
      />

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <ul className="space-y-3">
          {shown.map((r) => (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => { setSelectedId(r.id); setMessage(null); setResolution(""); }}
                className={cn("w-full rounded-2xl bg-card p-4 text-left shadow-sm ring-1 transition-all hover:shadow-md", r.id === selectedId ? "ring-2 ring-primary" : "ring-foreground/8")}
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-primary">{r.id}</span>
                  <Pill tone={statusMeta[r.status].tone}>{statusMeta[r.status].label}</Pill>
                </span>
                <span className="mt-1 block font-semibold">{r.customer}</span>
                <span className="line-clamp-2 block text-sm text-muted-foreground">{r.content}</span>
                <span className="mt-1.5 block text-xs text-muted-foreground">{r.channel}{r.order ? ` • ${r.order}` : ""} • {r.createdAt}</span>
              </button>
            </li>
          ))}
          {shown.length === 0 && <EmptyState icon={Inbox}>Không có yêu cầu nào ở trạng thái này.</EmptyState>}
        </ul>

        {selected ? (
          <Panel
            title={<span className="flex flex-wrap items-center gap-2">{selected.customer} <Pill tone={statusMeta[selected.status].tone}>{statusMeta[selected.status].label}</Pill></span>}
            description={`${selected.phone} • ${selected.channel}${selected.order ? ` • Đơn ${selected.order}` : ""} • Phụ trách: ${selected.assignedTo ?? "chưa có"}`}
            actions={
              selected.status === "new" ? (
                <button type="button" onClick={() => {
                  if (live) {
                    void unwrap(updateStaffCareRequest({ careCode: selected.id, status: "processing" })).then(refreshLive).then(() => setMessage({ text: `Bạn đã nhận xử lý ${selected.id}.`, tone: "success" })).catch((cause: unknown) => setMessage({ text: cause instanceof Error ? cause.message : "Không cập nhật được yêu cầu.", tone: "error" }));
                  } else {
                    update(selected.id, (r) => ({ ...r, status: "processing", assignedTo: actor }));
                    setMessage({ text: `Bạn đã nhận xử lý ${selected.id}.`, tone: "success" });
                  }
                }} className={btnPrimary}>Nhận xử lý</button>
              ) : undefined
            }
          >
            <ol className="space-y-3">
              {selected.interactions.map((i) => (
                <li key={i.id} className={cn("flex gap-3", i.direction === "out" && "flex-row-reverse")}>
                  <span className={cn("grid size-8 shrink-0 place-items-center rounded-full", i.direction === "in" ? "bg-sky-100 text-sky-700" : "bg-primary/10 text-primary")}>
                    {i.direction === "in" ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}
                  </span>
                  <div className={cn("max-w-[85%] rounded-2xl px-4 py-2.5 text-sm", i.direction === "in" ? "rounded-tl-sm bg-muted" : "rounded-tr-sm bg-primary/10")}>
                    <p>{i.content}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">{i.actor} • {i.time}</p>
                  </div>
                </li>
              ))}
            </ol>

            {selected.status === "closed" ? (
              <p className="mt-5 flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-900 ring-1 ring-emerald-200">
                <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                Kết quả xử lý: {selected.resolution}
              </p>
            ) : (
              <div className="mt-5 space-y-4 border-t border-border pt-4">
                <div className="flex flex-wrap items-center gap-2">
                  <select aria-label="Chiều trao đổi" value={reply.direction} onChange={(e) => setReply({ ...reply, direction: e.target.value as "in" | "out" })} className={cn(inputCls, "h-9 w-auto")}>
                    <option value="out">Cửa hàng trả lời khách</option>
                    <option value="in">Khách phản hồi thêm</option>
                  </select>
                  <input aria-label="Nội dung trao đổi" value={reply.content} onChange={(e) => setReply({ ...reply, content: e.target.value })} onKeyDown={(e) => e.key === "Enter" && addInteraction()} placeholder="Ghi lại lần trao đổi" className={cn(inputCls, "h-9 min-w-48 flex-1")} />
                  <button type="button" onClick={addInteraction} disabled={reply.content.trim().length < 2} className={btnSoft}><Send className="size-3.5" />Ghi nhận</button>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <input aria-label="Kết quả xử lý" value={resolution} onChange={(e) => setResolution(e.target.value)} placeholder="Kết quả xử lý (bắt buộc để đóng)" className={cn(inputCls, "h-9 min-w-48 flex-1")} />
                  <button type="button" onClick={close} className={btnPrimary}>Đóng yêu cầu</button>
                </div>
              </div>
            )}
          </Panel>
        ) : (
          <EmptyState icon={Headset}>Chọn một yêu cầu để xem chi tiết và xử lý.</EmptyState>
        )}
      </div>
    </>
  );
}
