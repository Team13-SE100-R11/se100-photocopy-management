"use client";

import { Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { StockKind, SupplierUpsertInput, SupplyUpsertInput } from "../dto";

export function SupplyDialog({
  open,
  mode,
  onClose,
  onSaveSupply,
  onSaveSupplier,
}: {
  open: boolean;
  mode: "supply" | "supplier";
  onClose: () => void;
  onSaveSupply: (input: SupplyUpsertInput) => Promise<void> | void;
  onSaveSupplier: (input: SupplierUpsertInput) => Promise<void> | void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [kind, setKind] = useState<StockKind>("paper");
  const [unit, setUnit] = useState("Ram");
  const [receiveLabel, setReceiveLabel] = useState("Thùng (5 ram)");
  const [receiveFactor, setReceiveFactor] = useState(5);
  const [initialQty, setInitialQty] = useState(0);
  const [minLevel, setMinLevel] = useState(2);
  const [maxLevel, setMaxLevel] = useState(10);
  const [unitCost, setUnitCost] = useState(0);
  const [phone, setPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const inputCls =
    "h-10 w-full rounded-lg bg-primary/5 px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!code.trim() || !name.trim()) {
      setError("Vui lòng nhập đầy đủ mã và tên.");
      return;
    }
    if (mode === "supplier" && !/^(0|\+84)[0-9]{8,10}$/.test(phone.replace(/\s/g, ""))) {
      setError("Số điện thoại nhà cung cấp chưa hợp lệ.");
      return;
    }
    setBusy(true);
    try {
      if (mode === "supply") {
        await onSaveSupply({
          code: code.trim().toUpperCase(),
          name: name.trim(),
          kind,
          paperSize: kind === "paper" ? "A4" : undefined,
          unit: unit.trim() || "Ram",
          receiveUnitLabel: receiveLabel.trim() || unit.trim() || "Ram",
          receiveFactor: Math.max(1, receiveFactor),
          minLevel: Math.max(0, minLevel),
          maxLevel: Math.max(minLevel, maxLevel),
          unitCost: Math.max(0, unitCost),
          alertEnabled: true,
          initialQty: Math.max(0, initialQty),
        });
      } else {
        await onSaveSupplier({
          code: code.trim().toUpperCase(),
          name: name.trim(),
          phone: phone.replace(/\s/g, ""),
        });
      }
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Không lưu được dữ liệu.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      aria-labelledby="supply-dialog-title"
      className="m-auto w-[min(30rem,calc(100vw-2rem))] rounded-2xl bg-card p-0 text-card-foreground shadow-xl backdrop:bg-black/50"
    >
      {open && (
        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="flex items-start justify-between gap-3">
            <h2 id="supply-dialog-title" className="text-lg font-bold">
              {mode === "supply" ? "Thêm vật tư mới" : "Thêm nhà cung cấp"}
            </h2>
            <button type="button" aria-label="Đóng" onClick={onClose} className="grid size-8 place-items-center rounded-lg hover:bg-muted">
              <X className="size-4" />
            </button>
          </div>
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{error}</p>}
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-sm font-medium">
              Mã {mode === "supply" ? "vật tư" : "NCC"}
              <input value={code} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder={mode === "supply" ? "VT-A4-NEW" : "NCC-001"} className={`mt-1 ${inputCls}`} />
            </label>
            <label className="text-sm font-medium">
              Tên {mode === "supply" ? "vật tư" : "NCC"}
              <input value={name} onChange={(e) => setName(e.target.value)} placeholder={mode === "supply" ? "Giấy A4..." : "Công ty..."} className={`mt-1 ${inputCls}`} />
            </label>
          </div>
          {mode === "supply" ? (
            <>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-medium">
                  Loại
                  <select value={kind} onChange={(e) => setKind(e.target.value as StockKind)} className={`mt-1 ${inputCls}`}>
                    <option value="paper">Giấy</option>
                    <option value="ink">Mực in</option>
                    <option value="supply">Vật tư phụ</option>
                  </select>
                </label>
                <label className="text-sm font-medium">
                  Đơn vị tồn kho
                  <input value={unit} onChange={(e) => setUnit(e.target.value)} className={`mt-1 ${inputCls}`} />
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="text-sm font-medium">
                  Đơn vị nhập
                  <input value={receiveLabel} onChange={(e) => setReceiveLabel(e.target.value)} className={`mt-1 ${inputCls}`} />
                </label>
                <label className="text-sm font-medium">
                  Hệ số quy đổi
                  <input type="number" min={1} step={1} value={receiveFactor} onChange={(e) => setReceiveFactor(Number(e.target.value) || 1)} className={`mt-1 ${inputCls}`} />
                </label>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <label className="text-sm font-medium">
                  Tồn đầu
                  <input type="number" min={0} value={initialQty} onChange={(e) => setInitialQty(Number(e.target.value) || 0)} className={`mt-1 ${inputCls}`} />
                </label>
                <label className="text-sm font-medium">
                  Ngưỡng thấp
                  <input type="number" min={0} value={minLevel} onChange={(e) => setMinLevel(Number(e.target.value) || 0)} className={`mt-1 ${inputCls}`} />
                </label>
                <label className="text-sm font-medium">
                  Định mức max
                  <input type="number" min={0} value={maxLevel} onChange={(e) => setMaxLevel(Number(e.target.value) || 0)} className={`mt-1 ${inputCls}`} />
                </label>
              </div>
              <label className="block text-sm font-medium">
                Đơn giá tham khảo (đ)
                <input type="number" min={0} value={unitCost} onChange={(e) => setUnitCost(Number(e.target.value) || 0)} className={`mt-1 ${inputCls}`} />
              </label>
            </>
          ) : (
            <label className="block text-sm font-medium">
              Số điện thoại liên hệ
              <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0901234567" className={`mt-1 ${inputCls}`} />
            </label>
          )}
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={onClose} className="h-10 rounded-lg bg-muted px-4 text-sm font-medium">Hủy</button>
            <button type="submit" disabled={busy} className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50">
              <Plus className="size-4" />
              {busy ? "Đang lưu…" : "Lưu"}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
