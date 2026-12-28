"use client";

import { CheckCircle2, Send } from "lucide-react";
import { useState, useTransition } from "react";
import { isLive } from "@/lib/mock-config";
import { createPublicCareRequest } from "../care-actions";
import { addWebRequest } from "../services/care-store";
import { rememberRequest } from "./my-requests";
import { unwrap } from "@/lib/action-result";

const field =
  "h-10 w-full rounded-lg bg-muted px-3 text-sm ring-1 ring-border outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Khách gửi yêu cầu hỗ trợ trên web; yêu cầu được chuyển cho nhân viên xử lý (4.9.3). */
export function SupportRequestForm({ defaultName = "", defaultPhone = "" }: { defaultName?: string; defaultPhone?: string }) {
  const [v, setV] = useState({ customer: defaultName, phone: defaultPhone, order: "", content: "" });
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const submit = () => {
    if (!v.customer.trim() || v.phone.replace(/\D/g, "").length < 9 || v.content.trim().length < 10) {
      setError("Cần nhập họ tên, số điện thoại hợp lệ và nội dung ít nhất 10 ký tự.");
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const r = isLive("accounts")
          ? await unwrap(createPublicCareRequest({ customer: v.customer.trim(), phone: v.phone.trim(), order: v.order.trim(), content: v.content.trim() }))
          : addWebRequest({ customer: v.customer.trim(), phone: v.phone.trim(), order: v.order.trim(), content: v.content.trim() });
        rememberRequest(r.id);
        setSent(r.id);
        setV({ ...v, order: "", content: "" });
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Không gửi được yêu cầu. Vui lòng thử lại.");
      }
    });
  };

  return (
    <div className="space-y-3">
      {sent && (
        <p role="status" className="flex items-start gap-2 rounded-xl bg-emerald-50 p-3 text-sm font-medium text-emerald-900 ring-1 ring-emerald-200">
          <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
          Đã gửi yêu cầu {sent}. Câu trả lời sẽ hiện ở mục Yêu cầu của bạn.
        </p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor="sr-name" className="mb-1.5 block text-sm font-medium">Họ tên</label>
          <input id="sr-name" value={v.customer} onChange={(e) => setV({ ...v, customer: e.target.value })} className={field} />
        </div>
        <div>
          <label htmlFor="sr-phone" className="mb-1.5 block text-sm font-medium">Số điện thoại</label>
          <input id="sr-phone" inputMode="tel" value={v.phone} onChange={(e) => setV({ ...v, phone: e.target.value })} className={field} />
        </div>
      </div>
      <div>
        <label htmlFor="sr-order" className="mb-1.5 block text-sm font-medium">Mã đơn liên quan</label>
        <input id="sr-order" placeholder="DH-250524-012" value={v.order} onChange={(e) => setV({ ...v, order: e.target.value })} className={field} />
      </div>
      <div>
        <label htmlFor="sr-content" className="mb-1.5 block text-sm font-medium">Nội dung cần hỗ trợ</label>
        <textarea id="sr-content" rows={3} value={v.content} onChange={(e) => setV({ ...v, content: e.target.value })} className={`${field} h-auto resize-none py-2`} />
      </div>
      {error && <p role="alert" className="text-sm font-medium text-red-700">{error}</p>}
      <button
        type="button"
        onClick={submit}
        disabled={pending}
        className="inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground shadow-sm transition-all"
      >
        <Send className="size-4" />
        {pending ? "Đang gửi…" : "Gửi yêu cầu hỗ trợ"}
      </button>
    </div>
  );
}
