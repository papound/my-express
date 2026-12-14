"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, Search, X, Pencil, Trash2, Users, MessageCircle, Store } from "lucide-react";
import { AppShell } from "@/components/layout/AppShell";
import { Pagination } from "@/components/common/Pagination";
import type { NonVatCustomer, NonVatCustomerType } from "@/lib/non-vat/types";

const EMPTY_FORM = {
  cus_code: "",
  customer_type: "line_oa" as NonVatCustomerType,
  name: "",
  address: "",
  phone: "",
  line_name: "",
  line_id: "",
  ship_name: "",
  ship_address: "",
  ship_phone: "",
};

export function NonVatCustomersWorkspace() {
  const [items, setItems] = useState<NonVatCustomer[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<"all" | NonVatCustomerType>("all");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCode, setEditingCode] = useState<string | null>(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<NonVatCustomer | null>(null);
  const [deleting, setDeleting] = useState(false);

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), limit: "25" });
      if (filterType !== "all") params.set("type", filterType);
      if (query.trim()) params.set("q", query.trim());
      const res = await fetch(`/api/non-vat/customers?${params.toString()}`);
      const data = await res.json();
      if (res.ok) {
        setItems(data.items ?? []);
        setTotal(data.total ?? 0);
      }
    } finally {
      setLoading(false);
    }
  }, [filterType, page, query]);

  useEffect(() => {
    fetchCustomers();
  }, [fetchCustomers]);

  function openCreate() {
    setEditingCode(null);
    setForm(EMPTY_FORM);
    setErrorMsg(null);
    setModalOpen(true);
  }

  function openEdit(c: NonVatCustomer) {
    setEditingCode(c.cus_code);
    setForm({
      cus_code: c.cus_code,
      customer_type: c.customer_type,
      name: c.name,
      address: c.address,
      phone: c.phone,
      line_name: c.line_name,
      line_id: c.line_id,
      ship_name: c.ship_name,
      ship_address: c.ship_address,
      ship_phone: c.ship_phone,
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
        ? `/api/non-vat/customers/${encodeURIComponent(editingCode)}`
        : "/api/non-vat/customers";
      const method = editingCode ? "PUT" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setErrorMsg(data.error || "บันทึกไม่สำเร็จ");
        return;
      }
      setModalOpen(false);
      fetchCustomers();
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/non-vat/customers/${encodeURIComponent(deleteTarget.cus_code)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setDeleteTarget(null);
        fetchCustomers();
      } else {
        const data = await res.json().catch(() => ({}));
        setErrorMsg(data.error || "ไม่สามารถลบลูกค้าที่ถูกอ้างอิงในเอกสารได้");
        setDeleteTarget(null);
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
              <Users className="text-cyan-600" size={22} />
              ลูกค้า (Non-VAT)
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
              ฐานข้อมูลลูกค้า Line OA และ Walk-in แยกอิสระใน SQLite
            </p>
          </div>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-sm font-medium shadow-sm transition cursor-pointer"
          >
            <Plus size={16} />
            เพิ่มลูกค้าใหม่
          </button>
        </div>

        {errorMsg && !modalOpen && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm">
            {errorMsg}
          </div>
        )}

        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-sm">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
              {(
                [
                  { id: "all", label: "ทั้งหมด" },
                  { id: "line_oa", label: "Line OA" },
                  { id: "walk_in", label: "Walk-in" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setFilterType(tab.id);
                    setPage(1);
                  }}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    filterType === tab.id
                      ? "bg-white text-cyan-700 shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative w-full md:w-96">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setPage(1);
                }}
                placeholder="ค้นหาชื่อบิล, ชื่อ LINE, LINE ID, เบอร์โทร..."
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
                  title="ล้างคำค้นหา"
                >
                  <X size={15} />
                </button>
              )}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-slate-600 bg-slate-50">
                  <th className="py-2.5 px-3 font-semibold">รหัส</th>
                  <th className="py-2.5 px-3 font-semibold">ประเภท</th>
                  <th className="py-2.5 px-3 font-semibold">ชื่อออกบิล</th>
                  <th className="py-2.5 px-3 font-semibold">LINE OA</th>
                  <th className="py-2.5 px-3 font-semibold">เบอร์โทร</th>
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
                      ไม่พบข้อมูลลูกค้า
                    </td>
                  </tr>
                ) : (
                  items.map((c) => (
                    <tr key={c.cus_code} className="border-b border-slate-100 hover:bg-slate-50/80">
                      <td className="py-2.5 px-3 font-mono text-xs font-semibold text-slate-700">
                        {c.cus_code}
                      </td>
                      <td className="py-2.5 px-3">
                        {c.customer_type === "line_oa" ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <MessageCircle size={12} /> Line OA
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-amber-50 text-amber-700 border border-amber-200">
                            <Store size={12} /> Walk-in
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-slate-900">{c.name}</div>
                        {c.address && <div className="text-xs text-slate-500 truncate max-w-xs">{c.address}</div>}
                      </td>
                      <td className="py-2.5 px-3 text-xs">
                        {c.line_name && <div className="font-medium text-slate-800">{c.line_name}</div>}
                        {c.line_id && <div className="text-slate-500 font-mono">{c.line_id}</div>}
                        {!c.line_name && !c.line_id && <span className="text-slate-400">-</span>}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600">{c.phone || "-"}</td>
                      <td className="py-2.5 px-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(c)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                          >
                            <Pencil size={13} /> แก้ไข
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(c)}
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
          <div className="bg-white rounded-2xl max-w-2xl w-full p-5 shadow-xl max-h-[90vh] overflow-y-auto space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                {editingCode ? `แก้ไขลูกค้า ${editingCode}` : "เพิ่มลูกค้า Non-VAT"}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ประเภทลูกค้า</label>
                  <select
                    value={form.customer_type}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, customer_type: e.target.value as NonVatCustomerType }))
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  >
                    <option value="line_oa">Line OA (LN-xxxx)</option>
                    <option value="walk_in">Walk-in (WI-xxxx)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    รหัสลูกค้า (เว้นว่างเพื่อสร้างอัตโนมัติ)
                  </label>
                  <input
                    type="text"
                    value={form.cus_code}
                    disabled={Boolean(editingCode)}
                    onChange={(e) => setForm((f) => ({ ...f, cus_code: e.target.value }))}
                    placeholder={form.customer_type === "line_oa" ? "เช่น LN-0001" : "เช่น WI-0001"}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm disabled:bg-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">ชื่อออกบิล *</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    ที่อยู่ (หาก Walk-in เว้นว่าง ระบบจะซ่อนบรรทัดที่อยู่บนบิล)
                  </label>
                  <textarea
                    rows={2}
                    value={form.address}
                    onChange={(e) => setForm((f) => ({ ...f, address: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">เบอร์โทร</label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              {form.customer_type === "line_oa" && (
                <div className="p-3 rounded-xl bg-emerald-50/50 border border-emerald-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-emerald-800 mb-1">
                      ชื่อ LINE (รองรับอีโมจิ)
                    </label>
                    <input
                      type="text"
                      value={form.line_name}
                      onChange={(e) => setForm((f) => ({ ...f, line_name: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-emerald-200 text-sm bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-emerald-800 mb-1">LINE ID / User ID</label>
                    <input
                      type="text"
                      value={form.line_id}
                      onChange={(e) => setForm((f) => ({ ...f, line_id: e.target.value }))}
                      className="w-full px-3 py-2 rounded-xl border border-emerald-200 text-sm bg-white"
                    />
                  </div>
                </div>
              )}

              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                <div className="text-xs font-semibold text-slate-700">ข้อมูลจัดส่ง (ถ้ามี)</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <input
                    type="text"
                    placeholder="ชื่อผู้รับ"
                    value={form.ship_name}
                    onChange={(e) => setForm((f) => ({ ...f, ship_name: e.target.value }))}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-sm bg-white"
                  />
                  <input
                    type="text"
                    placeholder="เบอร์ผู้รับ"
                    value={form.ship_phone}
                    onChange={(e) => setForm((f) => ({ ...f, ship_phone: e.target.value }))}
                    className="px-3 py-1.5 rounded-lg border border-slate-200 text-sm bg-white"
                  />
                  <input
                    type="text"
                    placeholder="ที่อยู่จัดส่ง"
                    value={form.ship_address}
                    onChange={(e) => setForm((f) => ({ ...f, ship_address: e.target.value }))}
                    className="sm:col-span-2 px-3 py-1.5 rounded-lg border border-slate-200 text-sm bg-white"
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
            <h3 className="text-base font-bold text-slate-900">ยืนยันการลบลูกค้า</h3>
            <p className="text-sm text-slate-600">
              ต้องการลบลูกค้า <strong>{deleteTarget.name}</strong> ({deleteTarget.cus_code}) ใช่หรือไม่?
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
