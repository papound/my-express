"use client";

import { useCallback, useEffect, useState } from "react";
import { Boxes, DownloadCloud, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Pagination } from "@/components/common/Pagination";
import type { NonVatProduct } from "@/lib/non-vat/types";

const EMPTY_FORM = {
  stk_code: "",
  description: "",
  unit_price: "0",
  unit: "ชิ้น",
};

export function NonVatProductsWorkspace() {
  const [items, setItems] = useState<NonVatProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  
  const [importing, setImporting] = useState(false);
  const [importBanner, setImportBanner] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<NonVatProduct | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchProducts = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: "25" });
      if (query.trim()) params.set("q", query.trim());
      const res = await fetch(`/api/non-vat/products?${params.toString()}`);
      const data = await res.json();
      if (res.ok) {
        setItems(data.items ?? []);
        setTotal(data.total ?? 0);
      }
    } finally {
      setLoading(false);
    }
  }, [page, query]);

  useEffect(() => {
    fetchProducts();
  }, [fetchProducts]);

  async function handleImportFromExpress() {
    setImporting(true);
    setErrorMsg(null);
    setImportBanner(null);
    try {
      const res = await fetch("/api/non-vat/products/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "นำเข้าสินค้าไม่สำเร็จ");
        return;
      }
      setImportBanner(
        `นำเข้าสินค้าสำเร็จ ${data.importedCount} รายการ จาก ${data.headOfficeName} (รหัสคลัง ${data.headOfficeLocCod}) โดยไม่นำเข้าจำนวนสต็อก`
      );
      setPage(1);
      fetchProducts();
    } finally {
      setImporting(false);
    }
  }

  function openCreate() {
    setEditingCode(null);
    setForm(EMPTY_FORM);
    setErrorMsg(null);
    setModalOpen(true);
  }

  function openEdit(p: NonVatProduct) {
    setEditingCode(p.stk_code);
    setForm({
      stk_code: p.stk_code,
      description: p.description,
      unit_price: String(p.unit_price),
      unit: p.unit,
    });
    setErrorMsg(null);
    setModalOpen(true);
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setErrorMsg(null);
    try {
      const url = editingCode
        ? `/api/non-vat/products/${encodeURIComponent(editingCode)}`
        : "/api/non-vat/products";
      const method = editingCode ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          stk_code: form.stk_code,
          description: form.description,
          unit_price: parseFloat(form.unit_price) || 0,
          unit: form.unit,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "บันทึกไม่สำเร็จ");
        return;
      }
      setModalOpen(false);
      fetchProducts();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/non-vat/products/${encodeURIComponent(deleteTarget.stk_code)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setDeleteTarget(null);
        fetchProducts();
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
              <Boxes className="text-cyan-600" size={22} />
              สินค้า/บริการ (Non-VAT)
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              จัดการรายการและราคาสำหรับเอกสาร Non-VAT (นำเข้าจาก STMAS/STLOC คลังสำนักงานใหญ่แบบ Read-Only ได้)
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={importing}
              onClick={handleImportFromExpress}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-cyan-300 bg-cyan-50 hover:bg-cyan-100 text-cyan-800 text-sm font-medium disabled:opacity-50 cursor-pointer"
            >
              <DownloadCloud size={16} />
              {importing ? "กำลังนำเข้า..." : "นำเข้าจาก Express (สนญ.)"}
            </button>
            <button
              type="button"
              onClick={openCreate}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-sm font-medium shadow-sm cursor-pointer"
            >
              <Plus size={16} />
              เพิ่มรายการใหม่
            </button>
          </div>
        </div>

        {importBanner && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
            {importBanner}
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
              placeholder="ค้นหารหัสสินค้า, ชื่อรายการ, หน่วยนับ..."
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
                  <th className="py-2.5 px-3 font-semibold">รหัสสินค้า</th>
                  <th className="py-2.5 px-3 font-semibold">รายละเอียด</th>
                  <th className="py-2.5 px-3 font-semibold">หน่วยนับ</th>
                  <th className="py-2.5 px-3 font-semibold text-right">ราคาต่อหน่วย</th>
                  <th className="py-2.5 px-3 font-semibold">แหล่งข้อมูล</th>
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
                      ยังไม่มีสินค้า กด &quot;นำเข้าจาก Express (สนญ.)&quot; หรือเพิ่มรายการใหม่
                    </td>
                  </tr>
                ) : (
                  items.map((p) => (
                    <tr key={p.stk_code} className="border-b border-slate-100 hover:bg-slate-50/80">
                      <td className="py-2.5 px-3 font-mono text-xs font-semibold text-slate-700">
                        {p.stk_code}
                      </td>
                      <td className="py-2.5 px-3 text-slate-900">{p.description}</td>
                      <td className="py-2.5 px-3 text-slate-600">{p.unit}</td>
                      <td className="py-2.5 px-3 text-right font-mono">
                        {Number(p.unit_price).toLocaleString("en-US", {
                          minimumFractionDigits: 2,
                          maximumFractionDigits: 2,
                        })}
                      </td>
                      <td className="py-2.5 px-3 text-xs">
                        {p.source === "express_import" ? (
                          <span className="px-2 py-0.5 rounded-full bg-cyan-50 text-cyan-700 border border-cyan-200">
                            Express (สนญ.)
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
                            เพิ่มเอง
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                          >
                            <Pencil size={13} /> แก้ไข
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(p)}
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
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                {editingCode ? `แก้ไขรายการ ${editingCode}` : "เพิ่มสินค้า/บริการ Non-VAT"}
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
            <form onSubmit={handleSave} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">รหัสสินค้า *</label>
                <input
                  type="text"
                  required
                  disabled={Boolean(editingCode)}
                  value={form.stk_code}
                  onChange={(e) => setForm((f) => ({ ...f, stk_code: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm disabled:bg-slate-100"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">รายละเอียด *</label>
                <input
                  type="text"
                  required
                  value={form.description}
                  onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ราคาต่อหน่วย</label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.unit_price}
                    onChange={(e) => setForm((f) => ({ ...f, unit_price: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">หน่วยนับ</label>
                  <input
                    type="text"
                    value={form.unit}
                    onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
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
                  {saving ? "กำลังบันทึก..." : "บันทึก"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 shadow-xl space-y-4">
            <h3 className="text-base font-bold text-slate-900">ยืนยันการลบสินค้า</h3>
            <p className="text-sm text-slate-600">
              ต้องการลบรายการ <strong>{deleteTarget.description}</strong> ({deleteTarget.stk_code}) ใช่หรือไม่?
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
