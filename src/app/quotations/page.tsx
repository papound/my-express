"use client";

import { useEffect, useState, useCallback } from "react";
import { Search, RefreshCw, Printer, Calendar, ShoppingCart, Eye, Download, X, Plus } from "lucide-react";
import Link from "next/link";
import { AppShell } from "@/components/layout/AppShell";
import { printPdf, downloadPdf } from "@/lib/pdf/client";
import { Pagination } from "@/components/common/Pagination";
import { QuotationDetailModal } from "@/components/quotations/QuotationDetailModal";
import { CreateQuotationModal, type QuotationFormInitialData } from "@/components/quotations/CreateQuotationModal";
import { InvoiceDetailModal } from "@/components/invoices/InvoiceDetailModal";
import { isWriteAllowedCompany } from "@/lib/write-companies";

interface LinkedInvoiceBrief {
  DOCNUM: string;
  DOCDAT: string | null;
  RECTYP: string;
  NETAMT: number;
  DOCSTAT: string;
}

interface Quotation {
  SONUM: string;
  SODAT: string | null;
  CUSCOD: string;
  DLVDAT: string | null;
  NETAMT: number;
  VATAMT: number;
  TOTAL: number;
  DOCSTAT: string;
  customer?: { CUSNAM: string };
  invoices?: LinkedInvoiceBrief[];
}

const STATUS_CONFIG: Record<string, { label: string; badgeClass: string }> = {
  N: {
    label: "เปิดเสนอราคา",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200/80",
  },
  "0": {
    label: "เปิดเสนอราคา",
    badgeClass: "bg-amber-50 text-amber-700 border-amber-200/80",
  },
  F: {
    label: "สำเร็จ (เสร็จสิ้น)",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
  },
  C: {
    label: "ยกเลิก",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200/80",
  },
};

function fmtDate(d: string | null) {
  if (!d) return "-";
  return new Date(d).toLocaleDateString("th-TH", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

function fmtMoney(n: number) {
  return n.toLocaleString("th-TH", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export default function QuotationsPage() {
  const [records, setRecords] = useState<Quotation[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [selectedSonum, setSelectedSonum] = useState<string | null>(null);
  const [popupInvoiceDocnum, setPopupInvoiceDocnum] = useState<string | null>(null);
  const [activeCompanyId, setActiveCompanyId] = useState<string>("");
  const [activeMode, setActiveMode] = useState<"realtime" | "snapshot">("realtime");
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingQuotation, setEditingQuotation] = useState<QuotationFormInitialData | null>(null);

  useEffect(() => {
    fetch("/api/companies")
      .then((r) => r.json())
      .then((j) => {
        setActiveCompanyId(j.activeCompanyId || "");
        if (j.activeMode === "snapshot" || j.activeMode === "realtime") {
          setActiveMode(j.activeMode);
        }
      })
      .catch(() => {});
  }, []);

  const fetchData = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        search,
        status,
        page: String(page),
        limit: String(limit),
      });
      if (dateFrom) params.set("from", dateFrom);
      if (dateTo) params.set("to", dateTo);
      const res = await fetch(`/api/quotations?${params}`);
      const json = await res.json();
      setRecords(json.data ?? []);
      setTotal(json.total ?? 0);
    } finally {
      setLoading(false);
    }
  }, [search, status, dateFrom, dateTo, page, limit]);

  useEffect(() => {
    const t = setTimeout(fetchData, 300);
    return () => clearTimeout(t);
  }, [fetchData]);

  return (
    <AppShell>
      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-4 sm:space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
              รายการใบเสนอราคา (Quotations / Sales Order)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              พบข้อมูลทั้งหมด <strong className="text-slate-800">{total}</strong> ฉบับจาก OESO.DBF
            </p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-auto">
            {activeMode === "realtime" && isWriteAllowedCompany(activeCompanyId) && (
              <button
                onClick={() => setShowCreateModal(true)}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl shadow-sm transition"
              >
                <Plus size={14} />
                สร้างใบเสนอราคา ({activeCompanyId})
              </button>
            )}
            <button
              onClick={fetchData}
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200/80 hover:bg-slate-50 rounded-xl shadow-sm transition"
            >
              <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
              รีเฟรชข้อมูล
            </button>
          </div>
        </div>

        {/* Filter and Search */}
        <div className="bg-white rounded-2xl p-3.5 sm:p-4 border border-slate-200/80 shadow-sm space-y-3.5">
          <div className="flex flex-col md:flex-row gap-3 sm:gap-4 justify-between items-stretch md:items-center">
            <div className="relative flex-1 min-w-[240px] max-w-xl">
              <Search
                size={16}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
              />
              <input
                type="text"
                placeholder="ค้นหา เลขที่ใบเสนอราคา / รหัสลูกค้า / ชื่อ..."
                value={search}
                onChange={(e) => {
                  const val = e.target.value.replace(
                    /^[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E]+/,
                    ""
                  );
                  setSearch(val);
                  setPage(1);
                }}
                className="w-full pl-10 pr-9 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch("");
                    setPage(1);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 rounded-md hover:bg-slate-200/60 transition cursor-pointer"
                  title="ล้างคำค้นหา"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 p-1 bg-slate-100/80 rounded-xl border border-slate-200/60 overflow-x-auto max-w-full">
              {[
                { id: "all", label: "ทั้งหมด" },
                { id: "N", label: "เปิดอยู่" },
                { id: "F", label: "สำเร็จ" },
                { id: "C", label: "ยกเลิก" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => {
                    setStatus(tab.id);
                    setPage(1);
                  }}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition ${
                    status === tab.id
                      ? "bg-white text-blue-700 font-semibold shadow-sm"
                      : "text-slate-600 hover:text-slate-900"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Date Row */}
          <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2.5 sm:gap-3 text-xs">
            <span className="text-slate-500 flex items-center gap-1.5 font-medium">
              <Calendar size={14} className="text-slate-400" />
              วันที่เสนอราคา:
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setPage(1);
                }}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              <span className="text-slate-400">ถึง</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setPage(1);
                }}
                className="px-2.5 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
              />
              {(dateFrom || dateTo) && (
                <button
                  onClick={() => {
                    setDateFrom("");
                    setDateTo("");
                    setPage(1);
                  }}
                  className="text-xs text-slate-500 hover:text-slate-800 underline ml-1"
                >
                  ล้างวันที่
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="bg-slate-50/80 border-b border-slate-200/80 text-slate-600 font-bold uppercase tracking-wider text-left">
                <th className="py-3.5 px-4 w-32">เลขที่เอกสาร</th>
                <th className="py-3.5 px-4 w-28">วันที่</th>
                <th className="py-3.5 px-4">ลูกค้า</th>
                <th className="py-3.5 px-4 w-28">วันส่งของ</th>
                <th className="py-3.5 px-4 text-right w-32">ยอดสุทธิ</th>
                <th className="py-3.5 px-4 text-center w-28">สถานะ</th>
                <th className="py-3.5 px-4 min-w-[130px]">บิลขายที่เปิด</th>
                <th className="py-3.5 px-4 text-center w-28">พิมพ์ PDF</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={8} className="py-16 text-center text-slate-400">
                    <RefreshCw className="animate-spin inline-block mr-2" size={16} />
                    กำลังโหลดข้อมูลใบเสนอราคา...
                  </td>
                </tr>
              ) : records.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-16 text-center text-slate-400">
                    ไม่พบรายการใบเสนอราคา
                  </td>
                </tr>
              ) : (
                records.map((r) => {
                  const statusCfg =
                    STATUS_CONFIG[r.DOCSTAT] || {
                      label: r.DOCSTAT,
                      badgeClass: "bg-slate-100 text-slate-700",
                    };

                  return (
                    <tr
                      key={r.SONUM}
                      className="hover:bg-blue-50/30 transition-colors group"
                    >
                      <td className="py-3.5 px-4 font-mono font-bold text-slate-900 group-hover:text-blue-700">
                        <button
                          type="button"
                          onClick={() => setSelectedSonum(r.SONUM)}
                          className="text-left font-mono font-bold text-blue-600 hover:text-blue-800 hover:underline cursor-pointer"
                        >
                          {r.SONUM}
                        </button>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">
                        {fmtDate(r.SODAT)}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-slate-900">
                          {r.customer?.CUSNAM ?? r.CUSCOD}
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono">
                          รหัส: {r.CUSCOD}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-slate-600">
                        {fmtDate(r.DLVDAT)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900 text-sm">
                        ฿{fmtMoney(r.NETAMT)}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <span
                          className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-semibold border ${statusCfg.badgeClass}`}
                        >
                          {statusCfg.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        {r.invoices && r.invoices.length > 0 ? (
                          <div className="flex flex-wrap items-center gap-1.5">
                            {r.invoices.map((inv) => {
                              const isCredit =
                                inv.RECTYP === "3" ||
                                inv.RECTYP === "2" ||
                                inv.DOCNUM.startsWith("IV");
                              const isCash =
                                inv.RECTYP === "1" ||
                                inv.DOCNUM.startsWith("HS");
                              return (
                                <button
                                  key={inv.DOCNUM}
                                  type="button"
                                  onClick={() =>
                                    setPopupInvoiceDocnum(inv.DOCNUM)
                                  }
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-mono font-bold border transition cursor-pointer ${
                                    isCredit
                                      ? "bg-blue-50 text-blue-700 border-blue-200/80 hover:bg-blue-100"
                                      : isCash
                                      ? "bg-emerald-50 text-emerald-700 border-emerald-200/80 hover:bg-emerald-100"
                                      : "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200"
                                  }`}
                                  title={`เปิดดูรายละเอียดบิล ${inv.DOCNUM} (Popup)`}
                                >
                                  <span>{inv.DOCNUM}</span>
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <span className="text-slate-400 text-[11px]">-</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedSonum(r.SONUM)}
                            className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-lg border border-transparent hover:border-blue-200 transition cursor-pointer"
                            title="ดูรายละเอียดใบเสนอราคา (Popup)"
                          >
                            <Eye size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              printPdf(
                                `/api/pdf/quotation/${encodeURIComponent(r.SONUM)}`
                              )
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 text-slate-600 hover:text-blue-700 hover:bg-blue-50 rounded-lg border border-slate-200/80 hover:border-blue-200 transition text-[11px] font-medium"
                            title="สั่งพิมพ์เอกสาร"
                          >
                            <Printer size={13} className="text-blue-600" />
                            <span>พิมพ์</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              downloadPdf(
                                `/api/pdf/quotation/${encodeURIComponent(r.SONUM)}`,
                                `${r.SONUM}.pdf`
                              )
                            }
                            className="inline-flex items-center gap-1 px-2 py-1 text-slate-600 hover:text-emerald-700 hover:bg-emerald-50 rounded-lg border border-slate-200/80 hover:border-emerald-200 transition text-[11px] font-medium"
                            title="ดาวน์โหลด PDF"
                          >
                            <Download size={13} className="text-emerald-600" />
                            <span>โหลด</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pagination Bar */}
      <Pagination
        page={page}
        limit={limit}
        total={total}
        onPageChange={setPage}
        onLimitChange={(newLimit) => {
          setLimit(newLimit);
          setPage(1);
        }}
        loading={loading}
      />

      {/* Quotation Detail Popup Modal */}
      <QuotationDetailModal
        sonum={selectedSonum}
        onClose={() => setSelectedSonum(null)}
        activeCompanyId={activeMode === "realtime" ? activeCompanyId : ""}
        onMutated={fetchData}
        onEdit={(initial) => {
          setSelectedSonum(null);
          setEditingQuotation(initial);
          setShowCreateModal(true);
        }}
      />

      {/* Invoice Detail Popup on top of Quotations Table */}
      <InvoiceDetailModal
        docnum={popupInvoiceDocnum}
        onClose={() => setPopupInvoiceDocnum(null)}
      />

      {/* Create / Edit Quotation Modal */}
      {showCreateModal && (
        <CreateQuotationModal
          initialData={editingQuotation}
          onClose={() => {
            setShowCreateModal(false);
            setEditingQuotation(null);
          }}
          onCreated={() => {
            fetchData();
          }}
        />
      )}
    </div>
  </AppShell>
);
}
