"use client";

import { useState, useEffect, useId, useMemo } from "react";
import { createPortal } from "react-dom";
import { X, Search, Loader2, CheckCircle2, AlertCircle } from "lucide-react";

interface CustomerOption {
  CUSCOD: string;
  CUSNAM: string;
  TELNUM?: string;
}

interface InvoiceOption {
  DOCNUM: string;
  DOCDAT: string | null;
  RECTYP: string;
  BILNUM: string | null;
  NETAMT: number;
  REMAMT: number;
  DOCSTAT: string;
}

export interface BillingFormInitialData {
  bilnum: string;
  cuscod: string;
  cusnam: string;
  bildat: string;
  appdat: string;
  paycond: string;
  remark: string;
  docnums: string[];
}

interface CreateBillingModalProps {
  onClose: () => void;
  onCreated: (bilnum: string) => void;
  initialData?: BillingFormInitialData | null;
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

export function CreateBillingModal({
  onClose,
  onCreated,
  initialData,
}: CreateBillingModalProps) {
  const isEdit = Boolean(initialData?.bilnum);
  const titleId = useId();
  const [mounted, setMounted] = useState(false);

  const initialDocnums = useMemo(
    () => new Set(initialData?.docnums ?? []),
    [initialData?.docnums]
  );

  const [cusSearch, setCusSearch] = useState("");
  const [cusOptions, setCusOptions] = useState<CustomerOption[]>([]);
  const [selectedCus, setSelectedCus] = useState<CustomerOption | null>(
    initialData ? { CUSCOD: initialData.cuscod, CUSNAM: initialData.cusnam } : null
  );

  const [bildat, setBildat] = useState(
    () => initialData?.bildat || new Date().toISOString().slice(0, 10)
  );
  const [appdat, setAppdat] = useState(initialData?.appdat || "");
  const [paycond, setPaycond] = useState(initialData?.paycond || "");
  const [remark, setRemark] = useState(initialData?.remark || "");

  const [invoices, setInvoices] = useState<InvoiceOption[]>([]);
  const [loadingInvoices, setLoadingInvoices] = useState(false);
  const [selectedDocnums, setSelectedDocnums] = useState<Set<string>>(
    () => new Set(initialData?.docnums ?? [])
  );

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedBilnum, setSavedBilnum] = useState<string | null>(null);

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
      setInvoices([]);
      setSelectedDocnums(new Set());
      return;
    }

    let cancelled = false;
    const cusParam = encodeURIComponent(selectedCus.CUSCOD);
    setLoadingInvoices(true);

    fetch(`/api/invoices?cuscod=${cusParam}&rectyp=3&limit=100`)
      .then((r) => r.json())
      .catch(() => ({ data: [] }))
      .then((invJson) => {
        if (cancelled) return;
        const filtered: InvoiceOption[] = (invJson.data ?? []).filter(
          (inv: InvoiceOption) =>
            inv.DOCSTAT !== "C" &&
            ((inv.REMAMT ?? 0) > 0 || initialDocnums.has(inv.DOCNUM))
        );
        setInvoices(filtered);
        if (isEdit) {
          const availableSet = new Set(filtered.map((inv) => inv.DOCNUM));
          setSelectedDocnums(
            new Set(
              Array.from(initialDocnums).filter((doc) => availableSet.has(doc))
            )
          );
        } else {
          setSelectedDocnums(new Set());
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingInvoices(false);
      });

    return () => {
      cancelled = true;
    };
  }, [selectedCus, isEdit, initialDocnums]);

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
    invoices.length > 0 && selectedDocnums.size === invoices.length;

  const toggleAllInvoices = () => {
    if (allSelected) {
      setSelectedDocnums(new Set());
    } else {
      setSelectedDocnums(new Set(invoices.map((inv) => inv.DOCNUM)));
    }
  };

  const totalAmount = invoices.reduce((sum, inv) => {
    if (!selectedDocnums.has(inv.DOCNUM)) return sum;
    return sum + (inv.REMAMT ?? inv.NETAMT ?? 0);
  }, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!selectedCus) {
      setError("กรุณาเลือกลูกค้า");
      return;
    }

    const docnums = invoices
      .filter((inv) => selectedDocnums.has(inv.DOCNUM))
      .map((inv) => inv.DOCNUM);

    if (docnums.length === 0) {
      setError("กรุณาเลือกใบแจ้งหนี้อย่างน้อย 1 รายการ");
      return;
    }

    setSubmitting(true);
    try {
      const url = isEdit
        ? `/api/billing/${encodeURIComponent(initialData!.bilnum)}`
        : "/api/billing";
      const payload: Record<string, unknown> = {
        cuscod: selectedCus.CUSCOD,
        bildat,
        ...(appdat ? { appdat } : {}),
        paycond,
        remark,
        docnums,
        ...(isEdit ? { action: "update" } : {}),
      };

      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error || "ไม่สามารถบันทึกใบวางบิลได้");
        return;
      }

      const resultBilnum = String(json.bilnum || initialData?.bilnum || "");
      setSavedBilnum(resultBilnum);
      onCreated(resultBilnum);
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
              {isEdit
                ? `แก้ไขใบวางบิล ${initialData!.bilnum} (Express)`
                : "สร้างใบวางบิลใหม่ (Express)"}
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

          {savedBilnum && (
            <div className="flex items-center justify-between gap-2 p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs">
              <div className="flex items-center gap-2">
                <CheckCircle2 size={16} className="shrink-0" />
                <span>
                  {isEdit ? "บันทึกการแก้ไขใบวางบิล" : "สร้างใบวางบิล"}{" "}
                  <strong>{savedBilnum}</strong> ลง Express สำเร็จแล้ว!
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
                {!isEdit && (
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
                )}
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search
                    size={14}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                  />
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

          {/* Dates & Payment Condition */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                วันที่วางบิล (BILDAT)
              </label>
              <input
                type="date"
                value={bildat}
                onChange={(e) => setBildat(e.target.value)}
                required
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                วันนัดรับเงิน (ไม่บังคับ)
              </label>
              <input
                type="date"
                value={appdat}
                onChange={(e) => setAppdat(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                เงื่อนไขการชำระเงิน (ไม่บังคับ)
              </label>
              <input
                type="text"
                placeholder="เช่น เครดิต 30 วัน"
                value={paycond}
                maxLength={100}
                onChange={(e) => setPaycond(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
          </div>

          {/* Remark */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              หมายเหตุ (ไม่บังคับ)
            </label>
            <input
              type="text"
              placeholder="ระบุหมายเหตุเพิ่มเติม..."
              value={remark}
              maxLength={200}
              onChange={(e) => setRemark(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
            />
          </div>

          {/* Selectable Invoices Table */}
          {selectedCus && (
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-semibold text-slate-700">
                  รายการใบแจ้งหนี้/ใบกำกับภาษี ({invoices.length} รายการ){" "}
                  <span className="text-rose-500">*</span>
                </label>
                {selectedDocnums.size > 0 && (
                  <span className="text-xs font-semibold text-blue-700">
                    เลือกแล้ว {selectedDocnums.size} รายการ
                  </span>
                )}
              </div>

              {loadingInvoices ? (
                <div className="flex items-center justify-center gap-2 py-8 border border-slate-200 rounded-xl bg-slate-50 text-xs text-slate-500">
                  <Loader2 size={15} className="animate-spin text-blue-600" />
                  <span>กำลังโหลดรายการใบแจ้งหนี้...</span>
                </div>
              ) : invoices.length === 0 ? (
                <div className="py-6 text-center border border-slate-200 rounded-xl bg-slate-50 text-xs text-slate-400">
                  ไม่พบใบแจ้งหนี้ที่ค้างชำระของลูกค้ารายนี้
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
                        <th className="text-right px-3 py-2">ยอดค้าง</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {invoices.map((inv) => {
                        const checked = selectedDocnums.has(inv.DOCNUM);
                        const linkedOtherBilnum =
                          inv.BILNUM &&
                          (!isEdit || inv.BILNUM !== initialData?.bilnum)
                            ? inv.BILNUM
                            : null;
                        return (
                          <tr
                            key={inv.DOCNUM}
                            className={checked ? "bg-blue-50/40" : "hover:bg-slate-50"}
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
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span>{inv.DOCNUM}</span>
                                {linkedOtherBilnum && (
                                  <span className="inline-flex items-center px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                                    วางบิลแล้ว: {linkedOtherBilnum}
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-2 py-2 text-slate-600">
                              {fmtDate(inv.DOCDAT)}
                            </td>
                            <td className="px-2 py-2 text-right text-slate-600 font-mono">
                              {fmtMoney(inv.NETAMT || 0)}
                            </td>
                            <td className="px-3 py-2 text-right font-mono font-medium text-slate-800">
                              {fmtMoney(inv.REMAMT ?? 0)}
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

          {/* Summary */}
          <div className="flex justify-end">
            <div className="w-72 space-y-1 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div className="flex justify-between text-slate-600">
                <span>จำนวนเอกสารที่เลือก</span>
                <span className="font-semibold text-slate-900">
                  {selectedDocnums.size} รายการ
                </span>
              </div>
              <div className="flex justify-between font-bold text-slate-900 pt-1 border-t border-slate-200">
                <span>รวมยอดวางบิลทั้งสิ้น</span>
                <span className="text-blue-700 font-mono">฿{fmtMoney(totalAmount)}</span>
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
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-xl shadow-sm transition"
            >
              {submitting && <Loader2 size={14} className="animate-spin" />}
              {submitting
                ? "กำลังส่งเข้า Jenkins → Express..."
                : isEdit
                ? "บันทึกการแก้ไขลง Express"
                : "บันทึกใบวางบิลลง Express"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
