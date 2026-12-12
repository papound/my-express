"use client";

import { useState, useEffect, useId } from "react";
import { createPortal } from "react-dom";
import { X, Search, Loader2, CheckCircle2, AlertCircle } from "lucide-react";

interface CustomerOption {
  CUSCOD: string;
  CUSNAM: string;
  TELNUM?: string;
}

interface BillingOption {
  BILNUM: string;
  BILDAT: string | null;
  CUSCOD: string;
  NETAMT: number;
  DOCSTAT: string;
}

interface UnpaidInvoiceOption {
  DOCNUM: string;
  DOCDAT: string | null;
  RECTYP: string;
  NETAMT: number;
  REMAMT: number;
  DOCSTAT: string;
}

interface CreateReceiptModalProps {
  onClose: () => void;
  onCreated: (docnum: string) => void;
}

function fmtDate(d: string | null): string {
  if (!d) return "-";
  return new Date(d).toLocaleDateString("th-TH", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function fmtMoney(n: number): string {
  return n.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function CreateReceiptModal({ onClose, onCreated }: CreateReceiptModalProps) {
  const titleId = useId();
  const [mounted, setMounted] = useState(false);

  const [cusSearch, setCusSearch] = useState("");
  const [cusOptions, setCusOptions] = useState<CustomerOption[]>([]);
  const [selectedCus, setSelectedCus] = useState<CustomerOption | null>(null);

  const [docdat, setDocdat] = useState(() => new Date().toISOString().slice(0, 10));
  const [payMethod, setPayMethod] = useState<"cash" | "cheque">("cash");
  const [bilnum, setBilnum] = useState("");
  const [bilOptions, setBilOptions] = useState<BillingOption[]>([]);
  const [loadingBilDetail, setLoadingBilDetail] = useState(false);

  const [unpaidInvoices, setUnpaidInvoices] = useState<UnpaidInvoiceOption[]>([]);
  const [loadingInvoices, setLoadingInvoices] = useState(false);
  const [selectedDocnums, setSelectedDocnums] = useState<Set<string>>(new Set());
  const [rcvamtMap, setRcvamtMap] = useState<Record<string, string>>({});

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdDocnum, setCreatedDocnum] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  useEffect(() => {
    if (!cusSearch.trim() || selectedCus) {
      setCusOptions([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await fetch(
          `/api/customers?search=${encodeURIComponent(cusSearch)}&status=all&limit=8`
        );
        const json = await res.json();
        setCusOptions(json.data ?? []);
      } catch {
        setCusOptions([]);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [cusSearch, selectedCus]);

  useEffect(() => {
    if (!selectedCus?.CUSCOD) {
      setBilOptions([]);
      setUnpaidInvoices([]);
      setSelectedDocnums(new Set());
      setRcvamtMap({});
      setBilnum("");
      return;
    }

    let cancelled = false;
    const cuscod = selectedCus.CUSCOD;
    const cusParam = encodeURIComponent(cuscod);
    setLoadingInvoices(true);

    Promise.all([
      fetch(`/api/billing?search=${cusParam}&limit=30`)
        .then((r) => r.json())
        .catch(() => ({ data: [] })),
      fetch(`/api/invoices?cuscod=${cusParam}&limit=100`)
        .then((r) => r.json())
        .catch(() => ({ data: [] })),
    ])
      .then(([bilJson, invJson]) => {
        if (cancelled) return;
        const bils: BillingOption[] = (bilJson.data ?? []).filter(
          (b: BillingOption) => b.CUSCOD === cuscod && b.DOCSTAT !== "C"
        );
        const invs: UnpaidInvoiceOption[] = (invJson.data ?? []).filter(
          (inv: UnpaidInvoiceOption) =>
            inv.DOCSTAT !== "C" &&
            (inv.REMAMT ?? 0) > 0 &&
            inv.RECTYP !== "9" &&
            inv.RECTYP !== "5"
        );
        setBilOptions(bils);
        setUnpaidInvoices(invs);
        const initialAmounts: Record<string, string> = {};
        for (const inv of invs) {
          initialAmounts[inv.DOCNUM] = String(inv.REMAMT);
        }
        setRcvamtMap(initialAmounts);
        setSelectedDocnums(new Set());
      })
      .finally(() => {
        if (!cancelled) setLoadingInvoices(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCus]);

  const handleBilnumChange = async (nextBilnum: string) => {
    setBilnum(nextBilnum);
    if (!nextBilnum) return;

    setLoadingBilDetail(true);
    try {
      const res = await fetch(`/api/billing/${encodeURIComponent(nextBilnum)}`);
      if (!res.ok) return;
      const json = await res.json();
      const bilInvoices: Array<{ DOCNUM?: string; REMAMT?: number; RECTYP?: string }> =
        Array.isArray(json.invoices) ? json.invoices : [];
      const unpaidSet = new Set(unpaidInvoices.map((inv) => inv.DOCNUM));
      const nextSelected = new Set<string>();
      for (const bi of bilInvoices) {
        const doc = String(bi.DOCNUM ?? "").trim();
        if (doc && unpaidSet.has(doc)) {
          nextSelected.add(doc);
        }
      }
      setSelectedDocnums(nextSelected);
    } catch {
      // ignore billing detail fetch errors
    } finally {
      setLoadingBilDetail(false);
    }
  };

  const toggleInvoice = (docnum: string) => {
    setSelectedDocnums((prev) => {
      const next = new Set(prev);
      if (next.has(docnum)) {
        next.delete(docnum);
      } else {
        next.add(docnum);
      }
      return next;
    });
  };

  const allSelected =
    unpaidInvoices.length > 0 && selectedDocnums.size === unpaidInvoices.length;

  const toggleAllInvoices = () => {
    if (allSelected) {
      setSelectedDocnums(new Set());
    } else {
      setSelectedDocnums(new Set(unpaidInvoices.map((inv) => inv.DOCNUM)));
    }
  };

  const totalRcvamt = unpaidInvoices.reduce((sum, inv) => {
    if (!selectedDocnums.has(inv.DOCNUM)) return sum;
    const val = Number(rcvamtMap[inv.DOCNUM] ?? inv.REMAMT);
    return sum + (Number.isFinite(val) && val > 0 ? val : 0);
  }, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!selectedCus) {
      setError("กรุณาเลือกลูกค้า");
      return;
    }

    const items = unpaidInvoices
      .filter((inv) => selectedDocnums.has(inv.DOCNUM))
      .map((inv) => ({
        docnum: inv.DOCNUM,
        rcvamt: Number(rcvamtMap[inv.DOCNUM] ?? inv.REMAMT),
      }));

    if (items.length === 0) {
      setError("กรุณาเลือกบิลที่ต้องการรับชำระอย่างน้อย 1 รายการ");
      return;
    }

    const invalidItem = items.find((it) => !Number.isFinite(it.rcvamt) || it.rcvamt <= 0);
    if (invalidItem) {
      setError(`กรุณาระบุยอดรับชำระที่มากกว่า 0 สำหรับเอกสาร ${invalidItem.docnum}`);
      return;
    }

    setSubmitting(true);
    try {
      const payload: Record<string, unknown> = {
        action: "create",
        cuscod: selectedCus.CUSCOD,
        docdat,
        payMethod,
        items,
      };
      if (bilnum.trim()) payload.bilnum = bilnum.trim();

      const res = await fetch("/api/receipts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error || "ไม่สามารถบันทึกใบเสร็จรับเงินได้");
        return;
      }

      const savedDocnum = String(json.docnum || json.rcpnum || "");
      setCreatedDocnum(savedDocnum);
      onCreated(savedDocnum);
    } catch (err) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการเชื่อมต่อ");
    } finally {
      setSubmitting(false);
    }
  };

  if (!mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs overflow-y-auto flex items-start justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
    >
      <div className="my-auto w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
          <div>
            <h3 id={titleId} className="text-base font-bold text-slate-900">
              สร้างใบเสร็จรับเงิน (RE) (Express)
            </h3>
            <p className="text-xs text-slate-500">
              ส่งผ่าน Jenkins (CT 121 → CT 114) → WIN-SERVER VFPOLEDB
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition"
            aria-label="ปิดหน้าต่าง"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {error && (
            <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {createdDocnum && (
            <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={16} className="shrink-0" />
                <span>
                  สร้างใบเสร็จรับเงิน <strong>{createdDocnum}</strong> ลง Express สำเร็จแล้ว!
                </span>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold hover:bg-emerald-700"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          )}

          {/* Customer */}
          <div className="space-y-1.5 relative">
            <label className="block text-xs font-semibold text-slate-700">
              ลูกค้า (ARMAS) <span className="text-rose-500">*</span>
            </label>
            {selectedCus ? (
              <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 text-xs">
                <div>
                  <span className="font-bold text-blue-900">{selectedCus.CUSCOD}</span>{" "}
                  <span className="text-blue-800">{selectedCus.CUSNAM}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCus(null);
                    setCusSearch("");
                  }}
                  className="text-blue-600 hover:text-blue-800 font-semibold"
                >
                  เปลี่ยน
                </button>
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="พิมพ์รหัสหรือชื่อลูกค้า..."
                    value={cusSearch}
                    onChange={(e) => setCusSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
                {cusOptions.length > 0 && (
                  <div className="absolute z-20 left-0 right-0 mt-1 max-h-48 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg divide-y divide-slate-100">
                    {cusOptions.map((c) => (
                      <button
                        key={c.CUSCOD}
                        type="button"
                        onClick={() => {
                          setSelectedCus(c);
                          setCusOptions([]);
                        }}
                        className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 transition flex items-center justify-between"
                      >
                        <span>
                          <strong className="text-slate-900">{c.CUSCOD}</strong> — {c.CUSNAM}
                        </span>
                        <span className="text-slate-400">{c.TELNUM}</span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Date, Payment Method, Optional Billing Note */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                วันที่ใบเสร็จ (DOCDAT)
              </label>
              <input
                type="date"
                value={docdat}
                onChange={(e) => setDocdat(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ชำระเงินโดย
              </label>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPayMethod("cash")}
                  className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    payMethod === "cash"
                      ? "bg-blue-50 border-blue-500 text-blue-700"
                      : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  เงินสด
                </button>
                <button
                  type="button"
                  onClick={() => setPayMethod("cheque")}
                  className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                    payMethod === "cheque"
                      ? "bg-blue-50 border-blue-500 text-blue-700"
                      : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  เช็ค
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                อ้างอิงใบวางบิล (ไม่บังคับ)
              </label>
              <div className="relative">
                <select
                  value={bilnum}
                  disabled={!selectedCus || loadingBilDetail}
                  onChange={(e) => handleBilnumChange(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-60"
                >
                  <option value="">-- ไม่ระบุใบวางบิล --</option>
                  {bilOptions.map((b) => (
                    <option key={b.BILNUM} value={b.BILNUM}>
                      {b.BILNUM} ({fmtDate(b.BILDAT)} · ฿{fmtMoney(b.NETAMT || 0)})
                    </option>
                  ))}
                </select>
                {loadingBilDetail && (
                  <Loader2
                    size={13}
                    className="absolute right-7 top-1/2 -translate-y-1/2 text-blue-500 animate-spin"
                  />
                )}
              </div>
            </div>
          </div>

          {/* Unpaid Invoices Table */}
          {selectedCus && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-700">
                  รายการบิลค้างชำระ ({unpaidInvoices.length} รายการ) <span className="text-rose-500">*</span>
                </label>
                {selectedDocnums.size > 0 && (
                  <span className="text-xs font-semibold text-teal-700">
                    เลือกแล้ว {selectedDocnums.size} รายการ
                  </span>
                )}
              </div>

              {loadingInvoices ? (
                <div className="flex items-center justify-center gap-2 py-8 border border-slate-200 rounded-xl bg-slate-50 text-xs text-slate-500">
                  <Loader2 size={15} className="animate-spin text-blue-600" />
                  <span>กำลังโหลดรายการบิลค้างชำระ...</span>
                </div>
              ) : unpaidInvoices.length === 0 ? (
                <div className="py-6 text-center border border-slate-200 rounded-xl bg-slate-50 text-xs text-slate-400">
                  ไม่พบบิลค้างชำระของลูกค้ารายนี้
                </div>
              ) : (
                <div className="border border-slate-200 rounded-xl overflow-hidden max-h-64 overflow-y-auto">
                  <table className="w-full text-xs">
                    <thead className="bg-slate-50 text-slate-600 border-b border-slate-200 sticky top-0">
                      <tr>
                        <th className="px-3 py-2 w-8 text-center">
                          <input
                            type="checkbox"
                            checked={allSelected}
                            onChange={toggleAllInvoices}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                            aria-label="เลือกทั้งหมด"
                          />
                        </th>
                        <th className="text-left px-2 py-2">เลขที่เอกสาร</th>
                        <th className="text-left px-2 py-2">วันที่</th>
                        <th className="text-right px-2 py-2">ยอดสุทธิ</th>
                        <th className="text-right px-2 py-2">ยอดค้าง</th>
                        <th className="text-right px-3 py-2 w-28">ยอดรับชำระ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {unpaidInvoices.map((inv) => {
                        const checked = selectedDocnums.has(inv.DOCNUM);
                        return (
                          <tr
                            key={inv.DOCNUM}
                            className={checked ? "bg-teal-50/40" : "hover:bg-slate-50"}
                          >
                            <td className="px-3 py-2 text-center">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleInvoice(inv.DOCNUM)}
                                className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                                aria-label={`เลือก ${inv.DOCNUM}`}
                              />
                            </td>
                            <td className="px-2 py-2 font-mono font-semibold text-slate-900">
                              {inv.DOCNUM}
                            </td>
                            <td className="px-2 py-2 text-slate-600">{fmtDate(inv.DOCDAT)}</td>
                            <td className="px-2 py-2 text-right text-slate-600">
                              {fmtMoney(inv.NETAMT || 0)}
                            </td>
                            <td className="px-2 py-2 text-right font-medium text-slate-800">
                              {fmtMoney(inv.REMAMT || 0)}
                            </td>
                            <td className="px-3 py-2">
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                value={rcvamtMap[inv.DOCNUM] ?? String(inv.REMAMT)}
                                onChange={(e) => {
                                  const val = e.target.value;
                                  setRcvamtMap((prev) => ({ ...prev, [inv.DOCNUM]: val }));
                                  if (!checked && Number(val) > 0) {
                                    setSelectedDocnums((prev) => new Set(prev).add(inv.DOCNUM));
                                  }
                                }}
                                className="w-full text-right px-2 py-1 border border-slate-200 rounded-lg bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {/* Total */}
          <div className="flex justify-end">
            <div className="w-64 space-y-1 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div className="flex justify-between font-bold text-slate-900">
                <span>รวมยอดรับชำระทั้งสิ้น</span>
                <span className="text-teal-700">฿{fmtMoney(totalRcvamt)}</span>
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-slate-600 bg-white border border-slate-200 rounded-xl hover:bg-slate-50"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-50 rounded-xl shadow-sm transition"
            >
              {submitting && <Loader2 size={14} className="animate-spin" />}
              {submitting ? "กำลังส่งเข้า Jenkins → Express..." : "บันทึกใบเสร็จรับเงินลง Express"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
