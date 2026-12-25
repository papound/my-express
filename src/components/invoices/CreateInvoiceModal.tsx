"use client";

import { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X, Plus, Trash2, Search, Loader2, CheckCircle2, AlertCircle } from "lucide-react";

interface CustomerOption {
  CUSCOD: string;
  CUSNAM: string;
  TELNUM?: string;
}

interface ProductOption {
  STKCOD: string;
  STKDES: string;
  QUCOD?: string;
  SELLPR1: number;
}

interface QuotationOption {
  SONUM: string;
  SODAT: string | null;
  YOUREF: string;
  NETAMT: number;
  DOCSTAT: string;
}

interface DepositOption {
  DOCNUM: string;
  DOCDAT: string | null;
  NETAMT: number;
  REMAMT: number;
  DOCSTAT: string;
}

export interface InvoiceLineItem {
  stkcod: string;
  stkdes: string;
  tqucod: string;
  ordqty: number;
  unitpr: number;
  discamt?: number;
  trnval?: number;
}

export interface InvoiceFormInitialData {
  docnum: string;
  rectyp: "0" | "1" | "3" | "5";
  cuscod: string;
  cusnam: string;
  docdat: string;
  youref: string;
  flgvat: string;
  sonum?: string;
  advnum?: string;
  advamt?: number;
  discamt?: number;
  paytrm?: number;
  paymentMethod?: "cash" | "cheque";
  tax?: number;
  items: InvoiceLineItem[];
}

interface CreateInvoiceModalProps {
  onClose: () => void;
  onCreated: (docnum: string) => void;
  initialData?: InvoiceFormInitialData | null;
}

const RECTYP_OPTIONS: Array<{ value: "3" | "1" | "0" | "5"; label: string }> = [
  { value: "3", label: "ขายเชื่อ / ใบกำกับภาษี (3)" },
  { value: "1", label: "ขายสด (1)" },
  { value: "0", label: "ใบรับเงินมัดจำ (0)" },
  { value: "5", label: "รับคืนสินค้า / ใบลดหนี้ (5)" },
];

export function CreateInvoiceModal({ onClose, onCreated, initialData }: CreateInvoiceModalProps) {
  const isEdit = Boolean(initialData?.docnum);
  const [mounted, setMounted] = useState(false);
  const [cusSearch, setCusSearch] = useState("");
  const [cusOptions, setCusOptions] = useState<CustomerOption[]>([]);
  const [selectedCus, setSelectedCus] = useState<CustomerOption | null>(
    initialData ? { CUSCOD: initialData.cuscod, CUSNAM: initialData.cusnam } : null
  );

  const [prodSearch, setProdSearch] = useState("");
  const [prodOptions, setProdOptions] = useState<ProductOption[]>([]);

  const [rectyp, setRectyp] = useState<"0" | "1" | "3" | "5">(initialData?.rectyp || "3");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "cheque">(initialData?.paymentMethod || "cash");
  const [docdat, setDocdat] = useState(
    () => initialData?.docdat || new Date().toISOString().slice(0, 10)
  );
  const [youref, setYouref] = useState(initialData?.youref || "");
  const [flgvat, setFlgvat] = useState(initialData?.flgvat || "2");
  const [sonum, setSonum] = useState(initialData?.sonum || "");
  const [soOptions, setSoOptions] = useState<QuotationOption[]>([]);
  const [showSoDropdown, setShowSoDropdown] = useState(false);
  const [loadingSoItems, setLoadingSoItems] = useState(false);
  const lastFetchedSonumRef = useRef(initialData?.sonum?.trim() || "");
  const soFetchSeqRef = useRef(0);
  const [advnum, setAdvnum] = useState(initialData?.advnum || "");
  const [advOptions, setAdvOptions] = useState<DepositOption[]>([]);
  const [showAdvDropdown, setShowAdvDropdown] = useState(false);
  const [advamt, setAdvamt] = useState<string>(
    initialData?.advamt ? String(initialData.advamt) : ""
  );
  const [headerDiscamt, setHeaderDiscamt] = useState<string>(
    initialData?.discamt ? String(initialData.discamt) : ""
  );
  const [whtEnabled, setWhtEnabled] = useState<boolean>(
    Boolean(initialData?.tax && initialData.tax > 0)
  );
  const [whtManual, setWhtManual] = useState<boolean>(
    Boolean(initialData?.tax && initialData.tax > 0)
  );
  const [whtAmount, setWhtAmount] = useState<string>(
    initialData?.tax && initialData.tax > 0 ? String(initialData.tax) : ""
  );
  const [paytrm, setPaytrm] = useState<string>(
    initialData?.paytrm !== undefined ? String(initialData.paytrm) : "30"
  );
  const [items, setItems] = useState<InvoiceLineItem[]>(initialData?.items || []);
  const [depositDesc, setDepositDesc] = useState<string>(
    initialData?.items?.[0]?.stkdes || ""
  );
  const [depositAmt, setDepositAmt] = useState<string>(() => {
    const first = initialData?.items?.[0];
    if (!first) return "";
    const val = first.trnval || first.ordqty * first.unitpr || 0;
    return val > 0 ? String(val) : "";
  });

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdDocnum, setCreatedDocnum] = useState<string | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!cusSearch.trim() || selectedCus) {
      setCusOptions([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/customers?search=${encodeURIComponent(cusSearch)}&status=all&limit=8`);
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
      setSoOptions([]);
      setAdvOptions([]);
      return;
    }
    let cancelled = false;
    const cusParam = encodeURIComponent(selectedCus.CUSCOD);
    Promise.all([
      fetch(`/api/quotations?cuscod=${cusParam}&limit=50`).then((r) => r.json()).catch(() => ({ data: [] })),
      fetch(`/api/invoices?rectyp=0&cuscod=${cusParam}&limit=50`).then((r) => r.json()).catch(() => ({ data: [] })),
    ]).then(([soJson, advJson]) => {
      if (cancelled) return;
      const sos: QuotationOption[] = (soJson.data ?? []).filter((q: QuotationOption) => q.DOCSTAT !== "C");
      const advs: DepositOption[] = (advJson.data ?? []).filter(
        (d: DepositOption) => d.DOCSTAT !== "C" && (d.REMAMT ?? 0) > 0
      );
      setSoOptions(sos);
      setAdvOptions(advs);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedCus]);

  useEffect(() => {
    if (!prodSearch.trim()) {
      setProdOptions([]);
      return;
    }
    const t = setTimeout(async () => {
      try {
        const res = await fetch(`/api/inventory?search=${encodeURIComponent(prodSearch)}&limit=8`);
        const json = await res.json();
        setProdOptions(json.data ?? []);
      } catch {
        setProdOptions([]);
      }
    }, 250);
    return () => clearTimeout(t);
  }, [prodSearch]);

  const findExactSoOption = (val: string) => {
    const trimmed = val.trim().toLowerCase();
    if (!trimmed) return undefined;
    return soOptions.find((q) => q.SONUM.toLowerCase() === trimmed);
  };

  const fetchQuotationItems = async (targetSonum: string) => {
    const trimmed = targetSonum.trim();
    if (!trimmed) return;
    const seq = ++soFetchSeqRef.current;
    lastFetchedSonumRef.current = trimmed;
    setLoadingSoItems(true);
    try {
      const res = await fetch(`/api/quotations/${encodeURIComponent(trimmed)}`);
      if (!res.ok) return;
      const json = await res.json();
      if (seq !== soFetchSeqRef.current) return;
      if (Array.isArray(json.items)) {
        setItems(
          json.items.map((it: {
            STKCOD?: string;
            STKDES?: string;
            TQUCOD?: string;
            ORDQTY?: number;
            UNITPR?: number;
          }) => ({
            stkcod: String(it.STKCOD ?? ""),
            stkdes: String(it.STKDES ?? ""),
            tqucod: String(it.TQUCOD ?? ""),
            ordqty: Number(it.ORDQTY) || 0,
            unitpr: Number(it.UNITPR) || 0,
          }))
        );
      }
    } catch {
      // ignore fetch errors
    } finally {
      if (seq === soFetchSeqRef.current) {
        setLoadingSoItems(false);
      }
    }
  };

  const addProduct = (p: ProductOption) => {
    setItems((prev) => [
      ...prev,
      {
        stkcod: p.STKCOD,
        stkdes: p.STKDES,
        tqucod: p.QUCOD || "ตั",
        ordqty: 1,
        unitpr: p.SELLPR1 || 0,
      },
    ]);
    setProdSearch("");
    setProdOptions([]);
  };

  const updateItem = (idx: number, patch: Partial<InvoiceLineItem>) => {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, ...patch } : it)));
  };

  const removeItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const isDeposit = rectyp === "0";
  const parsedDepositAmt = Math.max(0, Number(depositAmt) || 0);
  const subtotal = isDeposit
    ? parsedDepositAmt
    : items.reduce(
        (sum, it) => sum + Math.max(0, it.ordqty * it.unitpr - (it.discamt || 0)),
        0
      );
  const parsedDiscamt = isDeposit ? 0 : Math.max(0, Number(headerDiscamt) || 0);
  const afterDisc = Math.max(0, subtotal - parsedDiscamt);
  const parsedAdvamt = isDeposit ? 0 : Math.max(0, Number(advamt) || 0);
  const afterAdv = Math.max(0, afterDisc - parsedAdvamt);
  const vatamt =
    flgvat === "2"
      ? Math.round(afterAdv * 0.07 * 100) / 100
      : flgvat === "1"
      ? Math.round(((afterAdv * 7) / 107) * 100) / 100
      : 0;
  const netamt =
    flgvat === "2"
      ? Math.round((afterAdv + vatamt) * 100) / 100
      : Math.round(afterAdv * 100) / 100;
  const isCashSale = rectyp === "1";
  const preVatBase =
    flgvat === "1"
      ? Math.max(0, Math.round((afterAdv - vatamt) * 100) / 100)
      : afterAdv;
  const defaultWht3 = Math.round(preVatBase * 0.03 * 100) / 100;
  const parsedTax =
    isCashSale && whtEnabled
      ? whtManual
        ? Math.max(0, Math.round((Number(whtAmount) || 0) * 100) / 100)
        : defaultWht3
      : 0;
  const netReceived = Math.max(0, Math.round((netamt - parsedTax) * 100) / 100);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!selectedCus) {
      setError("กรุณาเลือกลูกค้า");
      return;
    }
    if (isDeposit) {
      if (!depositDesc.trim()) {
        setError("กรุณากรอกรายละเอียดเงินมัดจำ");
        return;
      }
      if (parsedDepositAmt <= 0) {
        setError("กรุณากรอกยอดที่มัดจำมากกว่า 0");
        return;
      }
    } else if (items.length === 0) {
      setError("กรุณาเพิ่มสินค้าอย่างน้อย 1 รายการ");
      return;
    }
    if (isCashSale && parsedTax > netamt) {
      setError("ยอดหักภาษี ณ ที่จ่ายต้องไม่เกินจำนวนเงินรวมทั้งสิ้น");
      return;
    }

    setSubmitting(true);
    try {
      const url = isEdit
        ? `/api/invoices/${encodeURIComponent(initialData!.docnum)}`
        : "/api/invoices";
      const payload: Record<string, unknown> = {
        action: isEdit ? "update" : "create",
        rectyp,
        cuscod: selectedCus.CUSCOD,
        docdat,
        youref,
        flgvat,
        items: isDeposit
          ? [
              {
                stkcod: "",
                stkdes: depositDesc.trim(),
                tqucod: "",
                ordqty: 0,
                unitpr: 0,
                trnval: parsedDepositAmt,
              },
            ]
          : items.map((it) => ({
              stkcod: it.stkcod,
              stkdes: it.stkdes,
              tqucod: it.tqucod,
              ordqty: it.ordqty,
              unitpr: it.unitpr,
              ...(it.discamt && it.discamt > 0 ? { discamt: it.discamt } : {}),
            })),
      };
      if (sonum.trim()) payload.sonum = sonum.trim();
      if (!isDeposit && advnum.trim()) payload.advnum = advnum.trim();
      if (!isDeposit && advamt.trim() && parsedAdvamt > 0) payload.advamt = parsedAdvamt;
      if (!isDeposit && headerDiscamt.trim() && parsedDiscamt > 0) payload.discamt = parsedDiscamt;
      if (rectyp === "3" && paytrm.trim()) payload.paytrm = Math.max(0, Number(paytrm) || 0);
      if (rectyp === "0" || rectyp === "1") payload.paymentMethod = paymentMethod;
      if (isCashSale) payload.tax = parsedTax;

      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error || "ไม่สามารถบันทึกเอกสารได้");
        return;
      }
      const savedDocnum = String(json.docnum || initialData?.docnum || "");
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
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs overflow-y-auto flex items-start justify-center p-4">
      <div className="my-auto w-full max-w-2xl bg-white rounded-2xl shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200 bg-slate-50">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              {isEdit
                ? `แก้ไขเอกสาร ${initialData!.docnum} (Express)`
                : "สร้างบิล / ใบกำกับภาษีใหม่ (Express)"}
            </h3>
            <p className="text-xs text-slate-500">
              ส่งผ่าน Jenkins (CT 121 → CT 114) → WIN-SERVER VFPOLEDB
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-200/60 transition"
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
                  {isEdit ? "บันทึกการแก้ไข" : "สร้างเอกสาร"} <strong>{createdDocnum}</strong> ลง Express สำเร็จแล้ว!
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

          {/* Document Type */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                ประเภทเอกสาร (RECTYP) <span className="text-rose-500">*</span>
              </label>
              <select
                value={rectyp}
                disabled={isEdit}
                onChange={(e) => setRectyp(e.target.value as "0" | "1" | "3" | "5")}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-60"
              >
                {RECTYP_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">ประเภทภาษี (FLGVAT)</label>
              <select
                value={flgvat}
                onChange={(e) => setFlgvat(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              >
                <option value="2">2 - แยก VAT 7%</option>
                <option value="1">1 - รวม VAT 7%</option>
                <option value="0">0 - ไม่มี VAT</option>
              </select>
            </div>
          </div>

          {/* Payment Method for Cash Sale / Deposit */}
          {(rectyp === "1" || rectyp === "0") && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ชำระเงินโดย (Default: เงินสด)
                </label>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("cash")}
                    className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                      paymentMethod === "cash"
                        ? "bg-blue-50 border-blue-500 text-blue-700"
                        : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    เงินสด
                  </button>
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("cheque")}
                    className={`flex-1 py-2 px-3 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                      paymentMethod === "cheque"
                        ? "bg-blue-50 border-blue-500 text-blue-700"
                        : "bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100"
                    }`}
                  >
                    เช็ค
                  </button>
                </div>
              </div>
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

          {/* Date, Credit Term, Reference */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">วันที่เอกสาร</label>
              <input
                type="date"
                value={docdat}
                onChange={(e) => setDocdat(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">อ้างอิง (YOUREF)</label>
              <input
                type="text"
                placeholder="เช่น PO / หมายเหตุอ้างอิง"
                value={youref}
                onChange={(e) => setYouref(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">เครดิต (วัน)</label>
              <input
                type="number"
                min={0}
                value={paytrm}
                disabled={rectyp !== "3"}
                onChange={(e) => setPaytrm(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 disabled:opacity-50"
              />
            </div>
          </div>

          {/* Optional SO & Deposit */}
          <div className={isDeposit ? "grid grid-cols-1 gap-3" : "grid grid-cols-1 sm:grid-cols-3 gap-3"}>
            <div className="relative">
              <label className="block text-xs font-semibold text-slate-700 mb-1">เลขที่ใบเสนอราคา (SONUM)</label>
              <div className="relative">
                <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder={selectedCus ? "ค้นหา/เลือกใบเสนอราคา..." : "เลือกลูกค้าก่อน (ไม่บังคับ)"}
                  value={sonum}
                  onFocus={() => setShowSoDropdown(true)}
                  onBlur={() => {
                    setTimeout(() => setShowSoDropdown(false), 180);
                    const exactMatch = findExactSoOption(sonum);
                    if (exactMatch && lastFetchedSonumRef.current !== exactMatch.SONUM) {
                      setSonum(exactMatch.SONUM);
                      fetchQuotationItems(exactMatch.SONUM);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      const exactMatch = findExactSoOption(sonum);
                      if (exactMatch) {
                        e.preventDefault();
                        setSonum(exactMatch.SONUM);
                        setShowSoDropdown(false);
                        if (lastFetchedSonumRef.current !== exactMatch.SONUM) {
                          fetchQuotationItems(exactMatch.SONUM);
                        }
                      }
                    }
                  }}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSonum(val);
                    if (!val.trim()) lastFetchedSonumRef.current = "";
                    setShowSoDropdown(true);
                  }}
                  className="w-full pl-8 pr-7 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
                {loadingSoItems ? (
                  <Loader2 size={13} className="absolute right-2 top-1/2 -translate-y-1/2 text-blue-500 animate-spin" />
                ) : sonum ? (
                  <button
                    type="button"
                    onClick={() => {
                      setSonum("");
                      lastFetchedSonumRef.current = "";
                    }}
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                    title="ล้าง"
                  >
                    <X size={13} />
                  </button>
                ) : null}
              </div>
              {showSoDropdown && selectedCus && (
                <div className="absolute z-20 left-0 right-0 mt-1 max-h-44 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg divide-y divide-slate-100">
                  {soOptions
                    .filter((q) => {
                      const qStr = sonum.trim().toLowerCase();
                      if (!qStr) return true;
                      return (
                        q.SONUM.toLowerCase().includes(qStr) ||
                        (q.YOUREF || "").toLowerCase().includes(qStr)
                      );
                    })
                    .slice(0, 15)
                    .map((q) => (
                      <button
                        key={q.SONUM}
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => {
                          setSonum(q.SONUM);
                          setShowSoDropdown(false);
                          fetchQuotationItems(q.SONUM);
                        }}
                        className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 transition flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-mono font-bold text-slate-900">{q.SONUM}</div>
                          {q.YOUREF && (
                            <div className="text-[11px] text-slate-500 truncate">{q.YOUREF}</div>
                          )}
                        </div>
                        <span className="text-[11px] text-slate-600 shrink-0">
                          ฿{(q.NETAMT || 0).toLocaleString("th-TH", { minimumFractionDigits: 2 })}
                        </span>
                      </button>
                    ))}
                  {soOptions.filter((q) => {
                    const qStr = sonum.trim().toLowerCase();
                    if (!qStr) return true;
                    return (
                      q.SONUM.toLowerCase().includes(qStr) ||
                      (q.YOUREF || "").toLowerCase().includes(qStr)
                    );
                  }).length === 0 && (
                    <div className="px-3 py-2.5 text-[11px] text-slate-400 text-center">
                      ไม่พบใบเสนอราคาของลูกค้านี้
                    </div>
                  )}
                </div>
              )}
            </div>
            {!isDeposit && (
              <>
                <div className="relative">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">เลขที่ใบมัดจำ (ADVNUM)</label>
                  <div className="relative">
                    <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      placeholder={selectedCus ? "ค้นหา/เลือกใบมัดจำ..." : "เลือกลูกค้าก่อน (ไม่บังคับ)"}
                      value={advnum}
                      onFocus={() => setShowAdvDropdown(true)}
                      onBlur={() => setTimeout(() => setShowAdvDropdown(false), 180)}
                      onChange={(e) => {
                        setAdvnum(e.target.value);
                        setShowAdvDropdown(true);
                      }}
                      className="w-full pl-8 pr-7 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                    />
                    {advnum && (
                      <button
                        type="button"
                        onClick={() => {
                          setAdvnum("");
                          setAdvamt("");
                        }}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        title="ล้าง"
                      >
                        <X size={13} />
                      </button>
                    )}
                  </div>
                  {showAdvDropdown && selectedCus && (
                    <div className="absolute z-20 left-0 right-0 mt-1 max-h-44 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg divide-y divide-slate-100">
                      {advOptions
                        .filter((d) => {
                          const qStr = advnum.trim().toLowerCase();
                          if (!qStr) return true;
                          return d.DOCNUM.toLowerCase().includes(qStr);
                        })
                        .slice(0, 15)
                        .map((d) => (
                          <button
                            key={d.DOCNUM}
                            type="button"
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              setAdvnum(d.DOCNUM);
                              setAdvamt(String(d.REMAMT));
                              setShowAdvDropdown(false);
                            }}
                            className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 transition flex items-center justify-between gap-2"
                          >
                            <span className="font-mono font-bold text-slate-900">{d.DOCNUM}</span>
                            <span className="text-[11px] text-emerald-700 font-medium shrink-0">
                              คงเหลือ ฿{(d.REMAMT || 0).toLocaleString("th-TH", { minimumFractionDigits: 2 })}
                            </span>
                          </button>
                        ))}
                      {advOptions.filter((d) => {
                        const qStr = advnum.trim().toLowerCase();
                        if (!qStr) return true;
                        return d.DOCNUM.toLowerCase().includes(qStr);
                      }).length === 0 && (
                        <div className="px-3 py-2.5 text-[11px] text-slate-400 text-center">
                          ไม่พบใบมัดจำคงเหลือของลูกค้านี้
                        </div>
                      )}
                    </div>
                  )}
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ยอดหักมัดจำ (ADVAMT)</label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder="0.00"
                    value={advamt}
                    onChange={(e) => setAdvamt(e.target.value)}
                    className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
              </>
            )}
          </div>

          {isDeposit ? (
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 border border-slate-200">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  รายละเอียดเงินมัดจำ <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  maxLength={200}
                  placeholder="เช่น เงินมัดจำค่าสินค้า / ค่าบริการ..."
                  value={depositDesc}
                  onChange={(e) => setDepositDesc(e.target.value)}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  ยอดที่มัดจำ <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  placeholder="0.00"
                  value={depositAmt}
                  onChange={(e) => setDepositAmt(e.target.value)}
                  className="w-full text-right px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
            </div>
          ) : (
            <>
              {/* Product Search */}
              <div className="space-y-1.5 relative">
                <label className="block text-xs font-semibold text-slate-700">
                  เพิ่มสินค้า (STMAS) <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Plus size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="พิมพ์รหัสหรือชื่อสินค้า เช่น 144535_12_L..."
                    value={prodSearch}
                    onChange={(e) => setProdSearch(e.target.value)}
                    className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  />
                </div>
                {prodOptions.length > 0 && (
                  <div className="absolute z-20 left-0 right-0 mt-1 max-h-48 overflow-y-auto bg-white border border-slate-200 rounded-xl shadow-lg divide-y divide-slate-100">
                    {prodOptions.map((p) => (
                      <button
                        key={p.STKCOD}
                        type="button"
                        onClick={() => addProduct(p)}
                        className="w-full text-left px-3 py-2 text-xs hover:bg-blue-50 transition flex items-center justify-between"
                      >
                        <span>
                          <strong className="text-slate-900">{p.STKCOD}</strong> — {p.STKDES}
                        </span>
                        <span className="font-semibold text-slate-600">
                          {(p.SELLPR1 || 0).toLocaleString("th-TH", { minimumFractionDigits: 2 })} ฿
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Items Table / Mobile Cards */}
              {items.length > 0 && (
                <div className="border border-slate-200 rounded-xl overflow-hidden">
                  {/* Mobile stacked cards */}
                  <div className="sm:hidden divide-y divide-slate-100">
                    {items.map((it, idx) => (
                      <div key={`${it.stkcod}-${idx}`} className="p-3 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900">{it.stkcod}</span>
                          <button
                            type="button"
                            onClick={() => removeItem(idx)}
                            className="p-1 text-slate-400 hover:text-rose-600"
                            aria-label="ลบรายการ"
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                        <input
                          type="text"
                          value={it.stkdes}
                          maxLength={200}
                          onChange={(e) => updateItem(idx, { stkdes: e.target.value })}
                          placeholder="รายละเอียดสินค้า"
                          className="w-full px-2.5 py-2 text-xs text-slate-700 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                        />
                        <div className="grid grid-cols-2 gap-2 items-end">
                          <div>
                            <label className="block text-[11px] text-slate-500 mb-1">จำนวน</label>
                            <input
                              type="number"
                              min={1}
                              step="1"
                              value={it.ordqty}
                              onChange={(e) => updateItem(idx, { ordqty: Math.max(1, Number(e.target.value) || 1) })}
                              className="w-full text-right px-2 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-500 mb-1">ราคา/หน่วย</label>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={it.unitpr}
                              onChange={(e) => updateItem(idx, { unitpr: Math.max(0, Number(e.target.value) || 0) })}
                              className="w-full text-right px-2 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] text-slate-500 mb-1">ส่วนลด</label>
                            <input
                              type="number"
                              min={0}
                              step="0.01"
                              value={it.discamt ?? 0}
                              onChange={(e) => updateItem(idx, { discamt: Math.max(0, Number(e.target.value) || 0) })}
                              className="w-full text-right px-2 py-1.5 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                            />
                          </div>
                          <div className="text-right">
                            <div className="text-[11px] text-slate-500 mb-1">รวม</div>
                            <div className="py-1.5 font-semibold text-slate-800">
                              {Math.max(0, it.ordqty * it.unitpr - (it.discamt || 0)).toLocaleString("th-TH", { minimumFractionDigits: 2 })}
                            </div>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Desktop table */}
                  <div className="hidden sm:block overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                        <tr>
                          <th className="text-left px-3 py-2">สินค้า</th>
                          <th className="text-right px-2 py-2 w-20">จำนวน</th>
                          <th className="text-right px-2 py-2 w-24">ราคา/หน่วย</th>
                          <th className="text-right px-2 py-2 w-24">ส่วนลด</th>
                          <th className="text-right px-3 py-2 w-24">รวม</th>
                          <th className="w-8"></th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {items.map((it, idx) => (
                          <tr key={`${it.stkcod}-${idx}`}>
                            <td className="px-3 py-2">
                              <div className="font-semibold text-slate-900">{it.stkcod}</div>
                              <input
                                type="text"
                                value={it.stkdes}
                                maxLength={200}
                                onChange={(e) => updateItem(idx, { stkdes: e.target.value })}
                                placeholder="รายละเอียดสินค้า"
                                className="w-full mt-1 px-2.5 py-1.5 text-xs min-w-[200px] text-slate-700 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                              />
                            </td>
                            <td className="px-2 py-2">
                              <input
                                type="number"
                                min={1}
                                step="1"
                                value={it.ordqty}
                                onChange={(e) => updateItem(idx, { ordqty: Math.max(1, Number(e.target.value) || 1) })}
                                className="w-full text-right px-2 py-1 border border-slate-200 rounded-lg"
                              />
                            </td>
                            <td className="px-2 py-2">
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                value={it.unitpr}
                                onChange={(e) => updateItem(idx, { unitpr: Math.max(0, Number(e.target.value) || 0) })}
                                className="w-full text-right px-2 py-1 border border-slate-200 rounded-lg"
                              />
                            </td>
                            <td className="px-2 py-2">
                              <input
                                type="number"
                                min={0}
                                step="0.01"
                                value={it.discamt ?? 0}
                                onChange={(e) => updateItem(idx, { discamt: Math.max(0, Number(e.target.value) || 0) })}
                                className="w-full text-right px-2 py-1 border border-slate-200 rounded-lg"
                              />
                            </td>
                            <td className="px-3 py-2 text-right font-semibold text-slate-800">
                              {Math.max(0, it.ordqty * it.unitpr - (it.discamt || 0)).toLocaleString("th-TH", { minimumFractionDigits: 2 })}
                            </td>
                            <td className="px-1 py-2 text-center">
                              <button
                                type="button"
                                onClick={() => removeItem(idx)}
                                className="p-1 text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 size={14} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
          )}

          {/* Header Discount & Totals */}
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            {!isDeposit ? (
              <div className="w-full sm:w-52 space-y-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ส่วนลดท้ายบิล
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    placeholder="0.00"
                    value={headerDiscamt}
                    onChange={(e) => setHeaderDiscamt(e.target.value)}
                    className="w-full text-right px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                  />
                </div>
                {isCashSale && (
                  <div className="space-y-1.5 pt-1">
                    <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={whtEnabled}
                        onChange={(e) => setWhtEnabled(e.target.checked)}
                        className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                      <span>หักภาษี ณ ที่จ่าย 3% (ก่อน VAT)</span>
                    </label>
                    {whtEnabled && (
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={whtManual ? whtAmount : String(defaultWht3)}
                          onChange={(e) => {
                            setWhtManual(true);
                            setWhtAmount(e.target.value);
                          }}
                          className="w-full text-right px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                        />
                        {whtManual && (
                          <button
                            type="button"
                            onClick={() => {
                              setWhtManual(false);
                              setWhtAmount("");
                            }}
                            className="shrink-0 px-2 py-1.5 text-[11px] font-medium text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition cursor-pointer"
                          >
                            รีเซ็ต 3%
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              <div />
            )}
            <div className="w-full sm:w-64 space-y-1 text-xs bg-slate-50 p-3 rounded-xl border border-slate-200">
              <div className="flex justify-between text-slate-600">
                <span>รวมเป็นเงิน</span>
                <span>{subtotal.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</span>
              </div>
              {!isDeposit && parsedDiscamt > 0 && (
                <div className="flex justify-between text-amber-700">
                  <span>ส่วนลดท้ายบิล</span>
                  <span>-{parsedDiscamt.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</span>
                </div>
              )}
              {!isDeposit && parsedAdvamt > 0 && (
                <div className="flex justify-between text-purple-700">
                  <span>หักเงินมัดจำ</span>
                  <span>-{parsedAdvamt.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</span>
                </div>
              )}
              <div className="flex justify-between text-slate-600">
                <span>ภาษีมูลค่าเพิ่ม 7%</span>
                <span>{vatamt.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</span>
              </div>
              <div className="flex justify-between font-bold text-slate-900 pt-1 border-t border-slate-200">
                <span>จำนวนเงินรวมทั้งสิ้น</span>
                <span>{netamt.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</span>
              </div>
              {isCashSale && whtEnabled && parsedTax > 0 && (
                <>
                  <div className="flex justify-between text-rose-700">
                    <span>หัก ณ ที่จ่าย (3%)</span>
                    <span>-{parsedTax.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</span>
                  </div>
                  <div className="flex justify-between font-bold text-emerald-700 pt-1 border-t border-slate-200">
                    <span>ยอดรับสุทธิ</span>
                    <span>{netReceived.toLocaleString("th-TH", { minimumFractionDigits: 2 })}</span>
                  </div>
                </>
              )}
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
                : "บันทึกเอกสารลง Express"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
