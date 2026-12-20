"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowRightLeft,
  Eye,
  FileText,
  Pencil,
  Plus,
  Printer,
  Search,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Pagination } from "@/components/common/Pagination";
import { bahtText } from "@/lib/baht-text";
import { printPdf } from "@/lib/pdf/client";
import { buildNonVatDocumentBodyHtml, NON_VAT_SHEET_CSS } from "@/lib/pdf/nonVatTemplate";
import { calculateBuy3Get1Discount } from "@/lib/non-vat/promo";
import { SearchableCombobox, type ComboboxOption } from "./SearchableCombobox";
import { SyncBackupButton } from "./SyncBackupButton";
import type {
  NonVatCompanySettings,
  NonVatCustomer,
  NonVatDocType,
  NonVatDocument,
  NonVatDocumentItem,
  NonVatProduct,
} from "@/lib/non-vat/types";

interface ItemDraft {
  stk_code: string;
  unit: string;
  description: string;
  quantity: string;
  unit_price: string;
}

const EMPTY_ITEM: ItemDraft = {
  stk_code: "",
  unit: "",
  description: "",
  quantity: "1",
  unit_price: "0",
};

export function NonVatDocumentWorkspace({ docType }: { docType: NonVatDocType }) {
  const isCashSale = docType === "cash_sale";
  const pageTitle = isCashSale ? "บิลเงินสด (Non-VAT)" : "ใบเสนอราคา (Non-VAT)";

  const [items, setItems] = useState<NonVatDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  
  const [customers, setCustomers] = useState<NonVatCustomer[]>([]);
  const [products, setProducts] = useState<NonVatProduct[]>([]);
  const [settings, setSettings] = useState<NonVatCompanySettings | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingDoc, setEditingDoc] = useState<NonVatDocument | null>(null);
  const [cusCode, setCusCode] = useState("");
  const [docDate, setDocDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [remark, setRemark] = useState("");
  const [promoBuy3Get1, setPromoBuy3Get1] = useState(false);
  const [draftItems, setDraftItems] = useState<ItemDraft[]>([{ ...EMPTY_ITEM }]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);

  const [previewDoc, setPreviewDoc] = useState<NonVatDocument | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<NonVatDocument | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [convertingId, setConvertingId] = useState<number | null>(null);

  const fetchDocuments = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        doc_type: docType,
        page: String(page),
        limit: "25",
      });
      if (query.trim()) params.set("q", query.trim());
      const res = await fetch(`/api/non-vat/documents?${params.toString()}`);
      const data = await res.json();
      if (res.ok) {
        setItems(data.items ?? []);
        setTotal(data.total ?? 0);
      }
    } finally {
      setLoading(false);
    }
  }, [docType, page, query]);

  const fetchLookups = useCallback(async () => {
    const [custRes, prodRes, setRes] = await Promise.all([
      fetch("/api/non-vat/customers?limit=10000"),
      fetch("/api/non-vat/products?limit=10000"),
      fetch("/api/non-vat/settings"),
    ]);
    if (custRes.ok) {
      const cData = await custRes.json();
      setCustomers(cData.items ?? []);
    }
    if (prodRes.ok) {
      const pData = await prodRes.json();
      setProducts(pData.items ?? []);
    }
    if (setRes.ok) {
      const sData = await setRes.json();
      setSettings(sData.settings ?? null);
    }
  }, []);

  useEffect(() => {
    fetchDocuments();
  }, [fetchDocuments]);

  useEffect(() => {
    fetchLookups();
  }, [fetchLookups]);

  const customerOptions = useMemo<ComboboxOption[]>(() => {
    return customers.map((c) => ({
      value: c.cus_code,
      label: `[${c.cus_code}] ${c.name}${c.line_name ? ` (${c.line_name})` : ""}`,
      sublabel: [c.phone, c.line_id].filter(Boolean).join(" • ") || undefined,
      searchText: `${c.cus_code} ${c.name} ${c.line_name} ${c.line_id} ${c.phone}`,
    }));
  }, [customers]);

  const productOptions = useMemo<ComboboxOption[]>(() => {
    return products.map((p) => ({
      value: p.stk_code,
      label: `${p.stk_code} - ${p.description}`,
      sublabel: `${Number(p.unit_price).toLocaleString("en-US")} บาท / ${p.unit || "ชิ้น"}`,
      searchText: `${p.stk_code} ${p.description} ${p.unit}`,
    }));
  }, [products]);

  const liveSubtotal = useMemo(() => {
    return draftItems.reduce((sum, row) => {
      const qty = parseFloat(row.quantity) || 0;
      const price = parseFloat(row.unit_price) || 0;
      return sum + qty * price;
    }, 0);
  }, [draftItems]);

  const livePromo = useMemo(() => {
    return calculateBuy3Get1Discount(
      draftItems.map((row) => ({
        unit: row.unit,
        quantity: parseFloat(row.quantity) || 0,
        unit_price: parseFloat(row.unit_price) || 0,
      })),
      promoBuy3Get1
    );
  }, [draftItems, promoBuy3Get1]);

  const liveTotal = useMemo(() => {
    return Math.max(0, Math.round((liveSubtotal - livePromo.discountAmount) * 100) / 100);
  }, [liveSubtotal, livePromo.discountAmount]);

  function openCreate() {
    setEditingDoc(null);
    setCusCode(customers[0]?.cus_code ?? "");
    setDocDate(new Date().toISOString().slice(0, 10));
    setRemark("");
    setPromoBuy3Get1(false);
    setDraftItems([{ ...EMPTY_ITEM }]);
    setErrorMsg(null);
    setModalOpen(true);
  }

  async function openEdit(doc: NonVatDocument) {
    const res = await fetch(`/api/non-vat/documents/${doc.id}`);
    const data = await res.json();
    const full: NonVatDocument = res.ok && data.document ? data.document : doc;
    setEditingDoc(full);
    setCusCode(full.cus_code);
    setDocDate(full.doc_date);
    setRemark(full.remark || "");
    setPromoBuy3Get1(Boolean(full.promo_buy3_get1));
    setDraftItems(
      (full.items && full.items.length > 0
        ? full.items
        : [{ seq_num: 1, stk_code: "", unit: "", description: "", quantity: 1, unit_price: 0, amount: 0 }]
      ).map((it) => ({
        stk_code: it.stk_code || "",
        unit: it.unit || "",
        description: it.description,
        quantity: String(it.quantity),
        unit_price: String(it.unit_price),
      }))
    );
    setErrorMsg(null);
    setModalOpen(true);
  }

  async function openPreview(doc: NonVatDocument) {
    const res = await fetch(`/api/non-vat/documents/${doc.id}`);
    const data = await res.json();
    setPreviewDoc(res.ok && data.document ? data.document : doc);
  }

  function handleSelectProduct(rowIndex: number, stkCode: string) {
    const prod = products.find((p) => p.stk_code === stkCode);
    setDraftItems((prev) =>
      prev.map((row, idx) =>
        idx === rowIndex
          ? {
              ...row,
              stk_code: stkCode,
              unit: prod ? prod.unit : row.unit,
              description: prod ? prod.description : row.description,
              unit_price: prod ? String(prod.unit_price) : row.unit_price,
            }
          : row
      )
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const preparedItems: NonVatDocumentItem[] = draftItems
        .filter((r) => r.description.trim().length > 0)
        .map((r, idx) => {
          const qty = parseFloat(r.quantity) || 0;
          const price = parseFloat(r.unit_price) || 0;
          return {
            seq_num: idx + 1,
            stk_code: r.stk_code,
            unit: r.unit.trim(),
            description: r.description.trim(),
            quantity: qty,
            unit_price: price,
            amount: Math.round(qty * price * 100) / 100,
          };
        });

      const url = editingDoc ? `/api/non-vat/documents/${editingDoc.id}` : "/api/non-vat/documents";
      const method = editingDoc ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          doc_type: docType,
          doc_date: docDate,
          cus_code: cusCode,
          remark,
          promo_buy3_get1: promoBuy3Get1,
          items: preparedItems,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "บันทึกเอกสารไม่สำเร็จ");
        return;
      }
      setModalOpen(false);
      fetchDocuments();
    } finally {
      setSaving(false);
    }
  }

  async function handleConvertToCashSale(doc: NonVatDocument) {
    setConvertingId(doc.id);
    setErrorMsg(null);
    setBannerMsg(null);
    try {
      const res = await fetch(`/api/non-vat/documents/${doc.id}/convert`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "แปลงเป็นบิลเงินสดไม่สำเร็จ");
        return;
      }
      setBannerMsg(
        `แปลงใบเสนอราคา ${doc.doc_num} เป็นบิลเงินสดเลขที่ ${data.document.doc_num} เรียบร้อยแล้ว`
      );
      fetchDocuments();
    } finally {
      setConvertingId(null);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/non-vat/documents/${deleteTarget.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setDeleteTarget(null);
        fetchDocuments();
      }
    } finally {
      setDeleting(false);
    }
  }

  return (
    <AppShell>
      <div className="p-4 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
              {isCashSale ? (
                <FileText className="text-cyan-600" size={22} />
              ) : (
                <ShoppingCart className="text-cyan-600" size={22} />
              )}
              {pageTitle}
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              ระบบเอกสาร Non-VAT แยกฐานข้อมูล SQLite จาก Express (ไม่มี VAT 7%)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <SyncBackupButton
              mode="non_vat_only"
              onSuccess={(msg) => {
                setErrorMsg(null);
                setBannerMsg(msg);
              }}
              onError={(err) => {
                setBannerMsg(null);
                setErrorMsg(err);
              }}
            />
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-sm font-medium shadow-sm cursor-pointer"
            >
              <Plus size={16} />
              {isCashSale ? "สร้างบิลเงินสด" : "สร้างใบเสนอราคา"}
            </button>
          </div>
        </div>

        {bannerMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
            {bannerMsg}
          </div>
        )}
        {errorMsg && !modalOpen && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            {errorMsg}
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-sm">
          <div className="relative w-full md:w-96">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="ค้นหาเลขที่เอกสาร, ชื่อลูกค้า, หมายเหตุ..."
              className="w-full pl-9 pr-9 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-cyan-500"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery("");
                  setPage(1);
                }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X size={15} />
              </button>
            )}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 bg-slate-50">
                  <th className="py-2.5 px-3 font-semibold">เลขที่</th>
                  <th className="py-2.5 px-3 font-semibold">วันที่</th>
                  <th className="py-2.5 px-3 font-semibold">ลูกค้า</th>
                  <th className="py-2.5 px-3 font-semibold text-right">รวมเงิน</th>
                  <th className="py-2.5 px-3 font-semibold">สถานะ</th>
                  <th className="py-2.5 px-3 font-semibold text-right">จัดการ</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      กำลังโหลดข้อมูล...
                    </td>
                  </tr>
                ) : items.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-slate-400">
                      ยังไม่มีเอกสาร
                    </td>
                  </tr>
                ) : (
                  items.map((doc) => (
                    <tr key={doc.id} className="border-b border-slate-100 hover:bg-slate-50/80">
                      <td className="py-2.5 px-3 font-mono font-semibold text-slate-800">
                        <div>{doc.doc_num}</div>
                        {doc.converted_from && (
                          <div className="text-[11px] text-slate-500">จาก {doc.converted_from}</div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{doc.doc_date}</td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-900">{doc.customer_name || doc.cus_code}</div>
                        {doc.remark && <div className="text-xs text-slate-500 truncate max-w-xs">{doc.remark}</div>}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono font-semibold text-slate-900">
                        {Number(doc.total_amount).toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                      <td className="py-2.5 px-3 text-xs">
                        {doc.status === "converted" ? (
                          <span className="px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 border border-indigo-200">
                            แปลงเป็นบิลแล้ว
                          </span>
                        ) : doc.status === "draft" ? (
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                            ร่าง
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                            ออกเอกสารแล้ว
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex flex-wrap justify-end items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openPreview(doc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                          >
                            <Eye size={13} /> ดูตัวอย่าง
                          </button>
                          <button
                            type="button"
                            onClick={() => printPdf(`/api/non-vat/documents/${doc.id}/pdf`)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-cyan-200 bg-cyan-50 hover:bg-cyan-100 text-xs font-medium text-cyan-800 cursor-pointer"
                          >
                            <Printer size={13} /> PDF
                          </button>
                          {!isCashSale && doc.status !== "converted" && (
                            <button
                              type="button"
                              disabled={convertingId === doc.id}
                              onClick={() => handleConvertToCashSale(doc)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-indigo-200 bg-indigo-50 hover:bg-indigo-100 text-xs font-medium text-indigo-700 disabled:opacity-50 cursor-pointer"
                            >
                              <ArrowRightLeft size={13} /> แปลงเป็นบิลเงินสด
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openEdit(doc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                          >
                            <Pencil size={13} /> แก้ไข
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(doc)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 hover:bg-red-50 text-xs font-medium text-red-600 cursor-pointer"
                          >
                            <Trash2 size={13} /> ลบ
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <Pagination
            page={page}
            limit={25}
            total={total}
            loading={loading}
            onPageChange={setPage}
            onLimitChange={() => {}}
          />
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-4xl w-full p-5 shadow-xl max-h-[92vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                {editingDoc ? `แก้ไข ${editingDoc.doc_num}` : isCashSale ? "สร้างบิลเงินสด (Non-VAT)" : "สร้างใบเสนอราคา (Non-VAT)"}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
              >
                <X size={18} />
              </button>
            </div>

            {errorMsg && (
              <div className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSave} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ลูกค้า *</label>
                  <SearchableCombobox
                    required
                    value={cusCode}
                    onChange={setCusCode}
                    options={customerOptions}
                    placeholder="พิมพ์รหัส, ชื่อลูกค้า, ชื่อ LINE หรือเบอร์โทร..."
                    emptyText="ไม่พบลูกค้าที่ตรงกับคำค้นหา"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">วันที่เอกสาร *</label>
                  <input
                    type="date"
                    required
                    value={docDate}
                    onChange={(e) => setDocDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-700">รายการสินค้า/บริการ</label>
                  <button
                    type="button"
                    onClick={() => setDraftItems((prev) => [...prev, { ...EMPTY_ITEM }])}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-xs font-medium text-slate-700 cursor-pointer"
                  >
                    <Plus size={14} /> เพิ่มแถว
                  </button>
                </div>

                <div className="space-y-2">
                  {draftItems.map((row, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2 rounded-xl border border-slate-200">
                      <div className="col-span-12 sm:col-span-3">
                        <SearchableCombobox
                          value={row.stk_code}
                          onChange={(val) => handleSelectProduct(idx, val)}
                          options={productOptions}
                          placeholder="ค้นหารหัส / ชื่อสินค้า..."
                          emptyText="ไม่พบสินค้า"
                          inputClassName="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs bg-white"
                        />
                      </div>
                      <div className="col-span-12 sm:col-span-3">
                        <input
                          type="text"
                          required
                          placeholder="รายละเอียดรายการ"
                          value={row.description}
                          onChange={(e) =>
                            setDraftItems((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, description: e.target.value } : r))
                            )
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-sm bg-white"
                        />
                      </div>
                      <div className="col-span-3 sm:col-span-1">
                        <input
                          type="text"
                          placeholder="หน่วย"
                          title="หน่วยนับ (เช่น ตัว, ชิ้น)"
                          value={row.unit}
                          onChange={(e) =>
                            setDraftItems((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, unit: e.target.value } : r))
                            )
                          }
                          className="w-full px-2 py-1.5 rounded-lg border border-slate-200 text-xs bg-white text-center"
                        />
                      </div>
                      <div className="col-span-3 sm:col-span-2">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="จำนวน"
                          value={row.quantity}
                          onChange={(e) =>
                            setDraftItems((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r))
                            )
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-sm bg-white text-right"
                        />
                      </div>
                      <div className="col-span-4 sm:col-span-2">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          placeholder="หน่วยละ"
                          value={row.unit_price}
                          onChange={(e) =>
                            setDraftItems((prev) =>
                              prev.map((r, i) => (i === idx ? { ...r, unit_price: e.target.value } : r))
                            )
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-sm bg-white text-right"
                        />
                      </div>
                      <div className="col-span-2 sm:col-span-1 text-right">
                        {draftItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setDraftItems((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1.5 rounded-lg text-red-500 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">หมายเหตุท้ายบิล</label>
                    <textarea
                      rows={2}
                      value={remark}
                      onChange={(e) => setRemark(e.target.value)}
                      placeholder="เช่น ลดราคาค่าตัด 10 บาท ออกแล้ว"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                    />
                  </div>
                  <label className="flex items-start gap-2.5 p-2.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer hover:bg-slate-100/80">
                    <input
                      type="checkbox"
                      checked={promoBuy3Get1}
                      onChange={(e) => setPromoBuy3Get1(e.target.checked)}
                      className="mt-0.5 h-4 w-4 rounded border-slate-300 text-cyan-600 focus:ring-cyan-500"
                    />
                    <div className="text-xs leading-relaxed">
                      <div className="font-semibold text-slate-800">
                        ใช้โปรโมชัน ซื้อ 3 แถม 1 (เฉพาะหน่วย &quot;ตัว&quot;)
                      </div>
                      <div className="text-slate-500">
                        {promoBuy3Get1 ? (
                          livePromo.freeCount > 0 ? (
                            <span className="text-emerald-700 font-medium">
                              หน่วย &quot;ตัว&quot; รวม {livePromo.eligibleQty} ตัว → แถม {livePromo.freeCount} ตัว (ลดตัวละ {livePromo.minUnitPrice.toLocaleString("en-US", { minimumFractionDigits: 2 })} บาท)
                            </span>
                          ) : (
                            <span>
                              พบหน่วย &quot;ตัว&quot; {livePromo.eligibleQty} ตัว (ต้องมีอย่างน้อย 4 ตัวจึงจะได้รับส่วนลด)
                            </span>
                          )
                        ) : (
                          "เปิดเพื่อหักส่วนลดตามราคาต่ำสุดของหน่วย ตัว ในบิล"
                        )}
                      </div>
                    </div>
                  </label>
                </div>
                <div className="p-3 rounded-xl bg-cyan-50 border border-cyan-200 text-right space-y-1">
                  {promoBuy3Get1 && livePromo.discountAmount > 0 && (
                    <div className="text-xs text-slate-600 space-y-0.5 pb-1 border-b border-cyan-200/80">
                      <div className="flex justify-between">
                        <span>ยอดรวมสินค้า</span>
                        <span className="font-mono">
                          {liveSubtotal.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} บาท
                        </span>
                      </div>
                      <div className="flex justify-between text-red-600 font-medium">
                        <span>ส่วนลด ซื้อ 3 แถม 1 ({livePromo.freeCount} ตัว)</span>
                        <span className="font-mono">
                          -{livePromo.discountAmount.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} บาท
                        </span>
                      </div>
                    </div>
                  )}
                  <div className="text-xs text-cyan-800">รวมเงินทั้งสิ้น (Non-VAT)</div>
                  <div className="text-xl font-bold text-slate-900 font-mono">
                    {liveTotal.toLocaleString("en-US", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{" "}
                    บาท
                  </div>
                  <div className="text-xs text-slate-600">( {bahtText(liveTotal)} )</div>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 text-sm text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-sm font-medium disabled:opacity-50 cursor-pointer"
                >
                  {saving ? "กำลังบันทึก..." : "บันทึกเอกสาร"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {previewDoc && settings && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-2 sm:p-4">
          <div className="bg-slate-100 rounded-2xl max-w-4xl w-full max-h-[92vh] overflow-y-auto p-2 sm:p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between bg-white px-4 py-2.5 rounded-xl border border-slate-200">
              <span className="font-semibold text-slate-800 text-sm">
                ตัวอย่างเอกสาร {previewDoc.doc_num}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => printPdf(`/api/non-vat/documents/${previewDoc.id}/pdf`)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-medium cursor-pointer"
                >
                  <Printer size={14} /> พิมพ์ PDF
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>
            </div>
            <p className="sm:hidden text-xs text-slate-500 text-center">
              เลื่อนซ้าย-ขวาเพื่อดูเอกสารเต็มแผ่น
            </p>
            <style dangerouslySetInnerHTML={{ __html: NON_VAT_SHEET_CSS }} />
            <div className="overflow-x-auto">
              <div
                className="min-w-[760px] mx-auto"
                dangerouslySetInnerHTML={{
                  __html: buildNonVatDocumentBodyHtml(previewDoc, settings),
                }}
              />
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">ยืนยันการลบเอกสาร</h3>
            <p className="text-sm text-slate-600">
              ต้องการลบเอกสาร <strong>{deleteTarget.doc_num}</strong> ใช่หรือไม่?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-sm text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                ยกเลิก
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleDelete}
                className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-medium disabled:opacity-50 cursor-pointer"
              >
                {deleting ? "กำลังลบ..." : "ยืนยันลบ"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
