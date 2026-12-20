"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, Printer, RefreshCw, Download, Tag, PenTool, Pencil, Ban, Trash2 } from "lucide-react";
import { printPdf, downloadPdf } from "@/lib/pdf/client";
import { SignaturePadModal } from "@/components/signatures/SignaturePadModal";
import {
  QuotationSheet,
  type QuotationDetailResponse,
} from "@/components/quotations/QuotationSheet";
import type { QuotationFormInitialData } from "@/components/quotations/CreateQuotationModal";
import { InvoiceDetailModal } from "@/components/invoices/InvoiceDetailModal";
import { isWriteAllowedCompany } from "@/lib/write-companies";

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

export function QuotationDetailModal({
  sonum,
  onClose,
  activeCompanyId,
  onEdit,
  onMutated,
}: {
  sonum: string | null;
  onClose: () => void;
  activeCompanyId?: string;
  onEdit?: (initial: QuotationFormInitialData) => void;
  onMutated?: () => void;
}) {
  const [data, setData] = useState<QuotationDetailResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [mutating, setMutating] = useState<"cancel" | "delete" | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [showItemCode, setShowItemCode] = useState(true);
  const [popupDocnum, setPopupDocnum] = useState<string | null>(null);
  const [showSignatureModal, setShowSignatureModal] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!sonum) {
      setData(null);
      setError("");
      setPopupDocnum(null);
      return;
    }

    const fetchData = async () => {
      setLoading(true);
      setError("");
      setPopupDocnum(null);
      try {
        const res = await fetch(`/api/quotations/${encodeURIComponent(sonum)}`);
        if (!res.ok) {
          const errJson = await res.json();
          throw new Error(errJson.error || "ไม่สามารถโหลดข้อมูลใบเสนอราคาได้");
        }
        const json = await res.json();
        setData(json);
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการโหลดข้อมูล");
      } finally {
        setLoading(false);
      }
    };

    fetchData();
  }, [sonum]);

  // Handle Escape key to close modal
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        if (popupDocnum) {
          setPopupDocnum(null);
        } else {
          onClose();
        }
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose, popupDocnum]);

  if (!sonum || !mounted) return null;

  const handlePrint = async () => {
    if (!data?.quotation?.SONUM) return;
    setIsPrinting(true);
    try {
      await printPdf(
        `/api/pdf/quotation/${encodeURIComponent(data.quotation.SONUM)}?showItemCode=${showItemCode}`,
        `กำลังเตรียมพิมพ์ใบเสนอราคา (${data.quotation.SONUM})...`
      );
    } finally {
      setIsPrinting(false);
    }
  };

  const handleDownload = async () => {
    if (!data?.quotation?.SONUM) return;
    setIsDownloading(true);
    try {
      await downloadPdf(
        `/api/pdf/quotation/${encodeURIComponent(data.quotation.SONUM)}?showItemCode=${showItemCode}`,
        `${data.quotation.SONUM}.pdf`,
        `กำลังดาวน์โหลดใบเสนอราคา (${data.quotation.SONUM}.pdf)...`
      );
    } finally {
      setIsDownloading(false);
    }
  };

  const canWrite =
    isWriteAllowedCompany(activeCompanyId) &&
    Boolean(data?.quotation) &&
    (data?.invoices?.length ?? 0) === 0;
  const docstat = data?.quotation?.DOCSTAT || "";

  const handleEditClick = () => {
    if (!data?.quotation || !onEdit) return;
    const rawDate = data.quotation.SODAT ? String(data.quotation.SODAT).slice(0, 10) : new Date().toISOString().slice(0, 10);
    onEdit({
      sonum: data.quotation.SONUM,
      cuscod: data.quotation.CUSCOD,
      cusnam: data.customer?.CUSNAM || data.quotation.CUSCOD,
      sodat: rawDate,
      youref: data.quotation.YOUREF || "",
      items: (data.items || []).map((it) => ({
        stkcod: it.STKCOD,
        stkdes: it.STKDES,
        tqucod: it.TQUCOD || "ตั",
        ordqty: it.ORDQTY,
        unitpr: it.UNITPR,
      })),
      remarks: (data.remarks || []).map((r) => r.REMARK),
    });
  };

  const handleCancelOrDelete = async (action: "cancel" | "delete") => {
    if (!data?.quotation?.SONUM) return;
    const targetSonum = data.quotation.SONUM;
    const confirmMsg =
      action === "cancel"
        ? `ยืนยันยกเลิกใบเสนอราคา ${targetSonum} (DOCSTAT = C) ใน ${activeCompanyId || "Express"}?`
        : `ยืนยันลบใบเสนอราคา ${targetSonum} ออกจาก ${activeCompanyId || "Express"}?`;
    if (!window.confirm(confirmMsg)) return;

    setMutating(action);
    setError("");
    try {
      const res = await fetch(`/api/quotations/${encodeURIComponent(targetSonum)}`, {
        method: action === "cancel" ? "PATCH" : "DELETE",
        headers: { "Content-Type": "application/json" },
        body: action === "cancel" ? JSON.stringify({ action: "cancel" }) : undefined,
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        setError(json.error || `ไม่สามารถ${action === "cancel" ? "ยกเลิก" : "ลบ"}ใบเสนอราคาได้`);
        return;
      }
      onMutated?.();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาด");
    } finally {
      setMutating(null);
    }
  };

  const statusCfg =
    data?.quotation?.DOCSTAT && STATUS_CONFIG[data.quotation.DOCSTAT]
      ? STATUS_CONFIG[data.quotation.DOCSTAT]
      : {
          label: data?.quotation?.DOCSTAT || "ไม่ระบุ",
          badgeClass: "bg-slate-100 text-slate-700 border-slate-200",
        };

  return createPortal(
    <div className="fixed inset-0 z-[60] overflow-y-auto">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      <div className="min-h-full flex items-start justify-center p-2.5 sm:p-4 md:p-6 pointer-events-none">
        {/* Modal Dialog Content */}
        <div className="relative w-full max-w-5xl bg-white rounded-2xl sm:rounded-3xl shadow-2xl border border-slate-200 z-10 overflow-hidden my-auto max-h-[calc(100vh-2rem)] sm:max-h-[calc(100vh-3rem)] flex flex-col pointer-events-auto">
        {/* Modal Top Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between px-4 sm:px-6 py-3 border-b border-slate-200 bg-slate-50 gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <span className="font-bold text-slate-800 text-xs sm:text-sm shrink-0">
              ใบเสนอราคา:
            </span>
            <span className="font-mono font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-lg border border-blue-200/60 text-xs truncate">
              {sonum}
            </span>
            {data?.quotation && (
              <span
                className={`inline-block px-2.5 py-0.5 font-bold text-[11px] rounded-md border shrink-0 ${statusCfg.badgeClass}`}
              >
                {statusCfg.label}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 self-end sm:self-auto shrink-0">
            {/* Show item code toggle */}
            <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200/80 text-xs font-medium text-slate-700 shadow-sm cursor-pointer hover:bg-slate-50 transition select-none">
              <input
                type="checkbox"
                checked={showItemCode}
                onChange={(e) => setShowItemCode(e.target.checked)}
                className="w-3.5 h-3.5 text-blue-600 rounded border-slate-300 focus:ring-blue-500 cursor-pointer"
              />
              <span className="flex items-center gap-1 text-[11px]">
                <Tag size={12} className="text-blue-600" />
                <span className="hidden sm:inline">แสดงรหัสสินค้า</span>
                <span className="sm:hidden">รหัส</span>
              </span>
            </label>

            <button
              type="button"
              onClick={handlePrint}
              disabled={isPrinting || loading || !data}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200/80 text-xs font-semibold text-slate-700 hover:text-blue-700 hover:bg-blue-50 hover:border-blue-200 transition shadow-sm cursor-pointer disabled:opacity-50"
              title="สั่งพิมพ์ใบเสนอราคา"
            >
              {isPrinting ? (
                <RefreshCw size={13} className="animate-spin text-blue-600" />
              ) : (
                <Printer size={13} className="text-blue-600" />
              )}
              <span>พิมพ์</span>
            </button>

            <button
              type="button"
              onClick={handleDownload}
              disabled={isDownloading || loading || !data}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200/80 text-xs font-semibold text-slate-700 hover:text-emerald-700 hover:bg-emerald-50 hover:border-emerald-200 transition shadow-sm cursor-pointer disabled:opacity-50"
              title="ดาวน์โหลด PDF"
            >
              {isDownloading ? (
                <RefreshCw size={13} className="animate-spin text-emerald-600" />
              ) : (
                <Download size={13} className="text-emerald-600" />
              )}
              <span>ดาวน์โหลด</span>
            </button>

            <button
              type="button"
              onClick={() => setShowSignatureModal(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200/80 text-xs font-semibold text-slate-700 hover:text-indigo-700 hover:bg-indigo-50 hover:border-indigo-200 transition shadow-sm cursor-pointer"
              title="จัดการและวาดลายเซ็นสำหรับใบเสนอราคา"
            >
              <PenTool size={13} className="text-indigo-600" />
              <span>ลายเซ็น</span>
            </button>

            {canWrite && docstat !== "F" && docstat !== "C" && onEdit && (
              <button
                type="button"
                onClick={handleEditClick}
                disabled={mutating !== null}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition shadow-sm cursor-pointer disabled:opacity-50"
                title={`แก้ไขใบเสนอราคา (${activeCompanyId || "Express"})`}
              >
                <Pencil size={13} />
                <span>แก้ไข</span>
              </button>
            )}

            {canWrite && docstat !== "F" && docstat !== "C" && (
              <button
                type="button"
                onClick={() => handleCancelOrDelete("cancel")}
                disabled={mutating !== null}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-50 border border-orange-200 text-xs font-semibold text-orange-700 hover:bg-orange-100 transition shadow-sm cursor-pointer disabled:opacity-50"
                title="ยกเลิกใบเสนอราคา (DOCSTAT=C)"
              >
                {mutating === "cancel" ? <RefreshCw size={13} className="animate-spin" /> : <Ban size={13} />}
                <span>ยกเลิกใบ</span>
              </button>
            )}

            {canWrite && docstat !== "F" && (
              <button
                type="button"
                onClick={() => handleCancelOrDelete("delete")}
                disabled={mutating !== null}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition shadow-sm cursor-pointer disabled:opacity-50"
                title={`ลบใบเสนอราคา (${activeCompanyId || "Express"})`}
              >
                {mutating === "delete" ? <RefreshCw size={13} className="animate-spin" /> : <Trash2 size={13} />}
                <span>ลบ</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-200/70 rounded-xl transition cursor-pointer"
              title="ปิดหน้าต่าง (Esc)"
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="p-3 sm:p-5 md:p-6 overflow-y-auto relative space-y-4 flex-1 min-h-0 bg-slate-50/40">
          {loading ? (
            <div className="py-24 text-center text-slate-400">
              <RefreshCw className="animate-spin inline-block mr-2" size={24} />
              <p className="text-sm mt-2 font-medium">กำลังโหลดรายละเอียดใบเสนอราคา...</p>
            </div>
          ) : error || !data ? (
            <div className="p-6 bg-red-50 text-red-700 rounded-2xl border border-red-200 text-sm text-center">
              {error || "ไม่พบข้อมูลใบเสนอราคา"}
            </div>
          ) : (
            <QuotationSheet
              data={data}
              showItemCode={showItemCode}
              onViewInvoice={(docnum) => setPopupDocnum(docnum)}
            />
          )}
        </div>
      </div>

      {/* Invoice Detail Popup on top of Quotation */}
      <InvoiceDetailModal
        docnum={popupDocnum}
        onClose={() => setPopupDocnum(null)}
      />

      {showSignatureModal && (
        <SignaturePadModal
          isOpen={showSignatureModal}
          onClose={() => setShowSignatureModal(false)}
          initialRole="approved"
        />
      )}
      </div>
    </div>,
    document.body
  );
}

