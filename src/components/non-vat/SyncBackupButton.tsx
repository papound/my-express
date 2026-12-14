"use client";

import { useState } from "react";
import { CloudUpload, DatabaseBackup, RefreshCw } from "lucide-react";

export type BackupMode = "full" | "non_vat_only";

export function SyncBackupButton({
  mode,
  label,
  className,
  onSuccess,
  onError,
}: {
  mode: BackupMode;
  label?: string;
  className?: string;
  onSuccess?: (message: string) => void;
  onError?: (error: string) => void;
}) {
  const [syncing, setSyncing] = useState(false);

  async function handleSyncBackup() {
    if (syncing) return;
    setSyncing(true);
    try {
      const res = await fetch("/api/non-vat/backup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        onError?.(data.error || "ไม่สามารถสั่ง Sync & Backup ได้");
        return;
      }
      onSuccess?.(data.message || "เริ่มงาน Sync & Backup บน Jenkins แล้ว");
    } catch {
      onError?.("เกิดข้อผิดพลาดในการเชื่อมต่อเซิร์ฟเวอร์");
    } finally {
      setSyncing(false);
    }
  }

  const isFull = mode === "full";
  const defaultLabel = isFull ? "Backup All (ทั้งระบบ)" : "Backup Non-VAT (บริษัทนี้)";
  const syncingLabel = isFull ? "กำลัง Backup All..." : "กำลัง Backup Non-VAT...";
  const Icon = isFull ? DatabaseBackup : CloudUpload;

  return (
    <button
      type="button"
      onClick={handleSyncBackup}
      disabled={syncing}
      className={
        className ||
        "inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-700 text-xs sm:text-sm font-medium shadow-sm cursor-pointer disabled:opacity-50"
      }
      title={
        isFull
          ? "Full Backup: Sync Non-VAT และสำรองข้อมูล Express ทุกบริษัท"
          : "Sync และสำรองเฉพาะฐานข้อมูล Non-VAT ของบริษัทที่เลือกอยู่"
      }
    >
      {syncing ? (
        <RefreshCw size={15} className="animate-spin" />
      ) : (
        <Icon size={15} />
      )}
      <span>{syncing ? syncingLabel : label || defaultLabel}</span>
    </button>
  );
}
