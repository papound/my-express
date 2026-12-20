import { bahtText } from "@/lib/baht-text";
import { escapeHtml } from "@/lib/html-escape";
import type { NonVatCompanySettings, NonVatDocument } from "@/lib/non-vat/types";

export function formatThaiBuddhistDate(isoDate: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec((isoDate || "").trim());
  if (!m) {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, "0");
    const mm = String(now.getMonth() + 1).padStart(2, "0");
    const yyyy = now.getFullYear() + 543;
    return `${dd} / ${mm} / ${yyyy}`;
  }
  const beYear = parseInt(m[1], 10) + 543;
  return `${m[3]} / ${m[2]} / ${beYear}`;
}

function formatMoney(val: number): string {
  return Number(val || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function formatQty(val: number): string {
  const n = Number(val || 0);
  return Number.isInteger(n)
    ? n.toLocaleString("en-US")
    : n.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function buildNonVatDocumentBodyHtml(
  doc: NonVatDocument,
  settings: NonVatCompanySettings
): string {
  const isCashSale = doc.doc_type === "cash_sale";
  const docTitle = isCashSale ? "บิลเงินสด" : "ใบเสนอราคา";
  const issuerName = escapeHtml(settings.issuer_name || "นายประชา นาควังศาตร์");
  const customerName = escapeHtml(doc.customer_name || doc.cus_code || "-");
  const rawAddress = (doc.customer_address || "").trim();
  const hideEmptyWalkInAddress = doc.customer_type === "walk_in" && !rawAddress;
  const showAddress = !hideEmptyWalkInAddress && rawAddress.length > 0;
  const formattedDate = formatThaiBuddhistDate(doc.doc_date);
  const items = doc.items ?? [];
  const totalText = bahtText(doc.total_amount);

  const itemRowsHtml = items
    .map((item, idx) => {
      const stkCode = (item.stk_code || "").trim();
      const stkCodeHtml = stkCode
        ? `<span style="font-family: monospace; font-weight: 600;">${escapeHtml(stkCode)}/ </span>`
        : "";
      return `
      <tr class="nv-item-row">
        <td class="nv-col-seq">${item.seq_num || idx + 1}</td>
        <td class="nv-col-desc">${stkCodeHtml}${escapeHtml(item.description)}</td>
        <td class="nv-col-qty">${formatQty(item.quantity)}</td>
        <td class="nv-col-price">${formatMoney(item.unit_price)}</td>
        <td class="nv-col-amt">${formatMoney(item.amount)}</td>
      </tr>`;
    })
    .join("");

  const remarkHtml = doc.remark?.trim()
    ? `<div class="nv-remark-box">
         <div class="nv-remark-title">หมายเหตุ</div>
         <div class="nv-remark-text">${escapeHtml(doc.remark).replace(/\n/g, "<br/>")}</div>
       </div>`
    : "";

  const signaturesHtml = isCashSale
    ? `<div class="nv-signatures">
         <div class="nv-sig-left">
           <div class="nv-sig-block">
             <div class="nv-sig-dots">............</div>
             <div class="nv-sig-label">ผู้ส่งสินค้า</div>
           </div>
           <div class="nv-sig-block">
             <div class="nv-sig-dots">..................</div>
             <div class="nv-sig-label">ผู้รับสินค้า</div>
           </div>
         </div>
         <div class="nv-sig-right">
           <div class="nv-sig-dots">..................</div>
           <div class="nv-sig-label">ผู้รับเงิน</div>
           <div class="nv-sig-thanks">ขอขอบคุณที่ท่านมาอุดหนุน</div>
         </div>
       </div>`
    : `<div class="nv-signatures">
         <div class="nv-sig-left">
           <div class="nv-sig-block">
             <div class="nv-sig-dots">..................</div>
             <div class="nv-sig-label">ผู้เสนอราคา</div>
           </div>
         </div>
         <div class="nv-sig-right">
           <div class="nv-sig-dots">..................</div>
           <div class="nv-sig-label">ผู้อนุมัติ / ผู้สั่งซื้อ</div>
           <div class="nv-sig-thanks">ขอขอบคุณที่ท่านไว้วางใจ</div>
         </div>
       </div>`;

  return `
  <div class="document-sheet nv-sheet">
    <div class="nv-header">
      <div class="nv-issuer">${issuerName}</div>
      <div class="nv-title-pill">${docTitle}</div>
    </div>

    <div class="nv-info-grid">
      <div class="nv-customer-box">
        <div class="nv-info-line">
          <span class="nv-label">ชื่อลูกค้า / Customers:</span>
          <span class="nv-value">${customerName}</span>
        </div>
        ${
          showAddress
            ? `<div class="nv-info-line nv-addr-line">
                 <span class="nv-label">ที่อยู่ / Address:</span>
                 <span class="nv-value">${escapeHtml(rawAddress).replace(/\n/g, "<br/>")}</span>
               </div>`
            : ""
        }
      </div>
      <div class="nv-doc-box">
        <div class="nv-doc-row">
          <span class="nv-label">เลขที่ / No.</span>
          <span class="nv-doc-val">${escapeHtml(doc.doc_num)}</span>
        </div>
        <div class="nv-doc-row">
          <span class="nv-label">วันที่ / Date</span>
          <span class="nv-doc-val">${escapeHtml(formattedDate)}</span>
        </div>
      </div>
    </div>

    <table class="nv-table">
      <thead>
        <tr>
          <th class="nv-col-seq">ลำดับที่<br/><span>Item</span></th>
          <th class="nv-col-desc">รหัสสินค้า / รายการ<br/><span>Code / Descriptions</span></th>
          <th class="nv-col-qty">จำนวน<br/><span>Quantity</span></th>
          <th class="nv-col-price">หน่วยละ<br/><span>Unit price</span></th>
          <th class="nv-col-amt">จำนวนเงิน<br/><span>Amount</span></th>
        </tr>
      </thead>
      <tbody>
        ${itemRowsHtml}
        ${
          Number(doc.discount_amount) > 0
            ? `<tr class="nv-discount-row">
                 <td class="nv-col-seq"></td>
                 <td class="nv-col-desc" style="color:#b91c1c;">ส่วนลดโปรโมชัน ซื้อ 3 แถม 1</td>
                 <td class="nv-col-qty"></td>
                 <td class="nv-col-price"></td>
                 <td class="nv-col-amt" style="color:#b91c1c;">-${formatMoney(Number(doc.discount_amount))}</td>
               </tr>`
            : ""
        }
        <tr class="nv-filler-row">
          <td class="nv-col-seq"></td>
          <td class="nv-col-desc nv-filler-desc">${remarkHtml}</td>
          <td class="nv-col-qty"></td>
          <td class="nv-col-price"></td>
          <td class="nv-col-amt"></td>
        </tr>
      </tbody>
      <tfoot>
        <tr class="nv-total-row">
          <td class="nv-total-word-label">ตัวอักษร</td>
          <td colspan="2" class="nv-total-word-val">( ${escapeHtml(totalText)} )</td>
          <td class="nv-total-label">รวมเงิน</td>
          <td class="nv-total-val">${formatMoney(doc.total_amount)}</td>
        </tr>
      </tfoot>
    </table>

    ${signaturesHtml}
  </div>`;
}

export const NON_VAT_SHEET_CSS = `
  .nv-sheet {
    width: 100%;
    max-width: 210mm;
    margin: 0 auto;
    background: #ffffff;
    color: #111827;
    padding: 12mm 12mm 10mm 12mm;
    font-family: "Sarabun", "Tahoma", "Noto Sans Thai", sans-serif;
    font-size: 13.5px;
    line-height: 1.45;
    box-sizing: border-box;
  }
  .nv-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 14px;
  }
  .nv-issuer {
    font-size: 20px;
    font-weight: 500;
    color: #111827;
    padding-left: 16px;
  }
  .nv-title-pill {
    min-width: 175px;
    text-align: center;
    padding: 12px 26px;
    font-size: 22px;
    font-weight: 600;
    color: #0f172a;
    border: 1.5px solid #2b97b8;
    border-radius: 12px;
    background: linear-gradient(180deg, #e3f7fd 0%, #b0e6f8 100%);
    box-shadow: 0 3px 6px rgba(43, 151, 184, 0.22);
  }
  .nv-info-grid {
    display: flex;
    gap: 16px;
    margin-bottom: 14px;
    align-items: stretch;
  }
  .nv-customer-box {
    flex: 1 1 62%;
    border: 1px solid #2b97b8;
    padding: 8px 12px;
    min-height: 74px;
  }
  .nv-doc-box {
    flex: 0 0 34%;
    border: 1px solid #2b97b8;
    padding: 8px 14px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 10px;
  }
  .nv-info-line {
    display: flex;
    gap: 8px;
    margin-bottom: 6px;
  }
  .nv-info-line:last-child {
    margin-bottom: 0;
  }
  .nv-doc-row {
    display: flex;
    gap: 12px;
    align-items: baseline;
  }
  .nv-label {
    font-weight: 500;
    color: #111827;
    white-space: nowrap;
  }
  .nv-value, .nv-doc-val {
    color: #111827;
    font-weight: 400;
  }
  .nv-doc-val {
    white-space: nowrap;
  }
  .nv-table {
    width: 100%;
    border-collapse: collapse;
    border: 1px solid #2b97b8;
    table-layout: fixed;
  }
  .nv-table thead th {
    background-color: #d9f3fa;
    border: 1px solid #2b97b8;
    padding: 6px 8px;
    font-weight: 500;
    text-align: center;
    color: #111827;
    font-size: 13px;
  }
  .nv-table thead th span {
    font-weight: 400;
    font-size: 12px;
  }
  .nv-col-seq { width: 9%; text-align: center; }
  .nv-col-desc { width: 51%; text-align: left; overflow-wrap: break-word; }
  .nv-col-qty { width: 11%; text-align: center; }
  .nv-col-price { width: 13%; text-align: right; white-space: nowrap; }
  .nv-col-amt { width: 16%; text-align: right; white-space: nowrap; }

  .nv-table tbody td {
    border-left: 1px solid #2b97b8;
    border-right: 1px solid #2b97b8;
    padding: 5px 8px;
    vertical-align: top;
  }
  .nv-filler-row td {
    height: 150px;
    vertical-align: bottom;
    padding-bottom: 10px;
  }
  .nv-remark-box {
    padding-left: 22px;
  }
  .nv-remark-title {
    text-decoration: underline;
    font-weight: 600;
    margin-bottom: 2px;
  }
  .nv-remark-text {
    padding-left: 18px;
  }
  .nv-total-row td {
    border: 1px solid #2b97b8;
    padding: 7px 8px;
    font-size: 13.5px;
  }
  .nv-total-word-label {
    text-align: center;
    color: #111827;
  }
  .nv-total-word-val {
    text-align: center;
    font-weight: 500;
  }
  .nv-total-label {
    background-color: #d9f3fa;
    text-align: center;
    font-weight: 500;
  }
  .nv-total-val {
    text-align: right;
    font-weight: 600;
    white-space: nowrap;
    border-bottom: 3px double #dc2626 !important;
  }
  .nv-signatures {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    margin-top: 34px;
    padding: 0 24px;
  }
  .nv-sig-left {
    display: flex;
    gap: 32px;
  }
  .nv-sig-block, .nv-sig-right {
    text-align: center;
    min-width: 110px;
  }
  .nv-sig-dots {
    letter-spacing: 1px;
    margin-bottom: 4px;
  }
  .nv-sig-label {
    font-size: 13px;
  }
  .nv-sig-thanks {
    margin-top: 4px;
    font-size: 13px;
  }
`;

export function buildNonVatPdfHtml(
  doc: NonVatDocument,
  settings: NonVatCompanySettings
): string {
  const body = buildNonVatDocumentBodyHtml(doc, settings);
  return `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(doc.doc_num)}</title>
  <style>
    @page { size: A4 portrait; margin: 6mm 8mm; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #111827;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    ${NON_VAT_SHEET_CSS}
  </style>
</head>
<body>
  ${body}
</body>
</html>`;
}
