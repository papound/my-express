export const ALLOWED_SIGNATURE_ROLES = new Set([
  "authorized",
  "approved",
  "collector",
  "billing",
  "prepared",
  "checked",
  "acknowledged",
]);

export const ALLOWED_SIGNATURE_TYPES = new Set(["default", "custom", "blank"]);

const MAX_SIGNATURE_DATA_URL_BYTES = 700 * 1024; // 700 KB
const PNG_DATA_URL_REGEX = /^data:image\/png;base64,[A-Za-z0-9+/=]+$/;

export function isValidPngDataUrl(value: unknown): value is string {
  if (typeof value !== "string") return false;
  if (Buffer.byteLength(value, "utf8") > MAX_SIGNATURE_DATA_URL_BYTES) {
    return false;
  }
  return PNG_DATA_URL_REGEX.test(value);
}

export interface ValidatedQuotationPayload {
  cuscod: string;
  sodat?: string;
  youref: string;
  flgvat: string;
  items: Array<Record<string, unknown>>;
  remarks?: string[];
}

export function validateQuotationPayload(
  body: unknown
): { ok: true; data: ValidatedQuotationPayload } | { ok: false; error: string } {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Invalid request body." };
  }

  const record = body as Record<string, unknown>;
  const cuscod = typeof record.cuscod === "string" ? record.cuscod.trim() : "";
  if (!cuscod || cuscod.length > 30) {
    return {
      ok: false,
      error: "cuscod is required and must be at most 30 characters.",
    };
  }

  const sodat =
    typeof record.sodat === "string" ? record.sodat.trim() : undefined;
  if (sodat !== undefined && sodat.length > 30) {
    return { ok: false, error: "sodat must be at most 30 characters." };
  }

  const youref =
    typeof record.youref === "string" ? record.youref.trim() : "";
  if (youref.length > 100) {
    return { ok: false, error: "youref must be at most 100 characters." };
  }

  const flgvat =
    typeof record.flgvat === "string" ? record.flgvat.trim() : "2";
  if (flgvat.length > 5) {
    return { ok: false, error: "flgvat must be at most 5 characters." };
  }

  if (!Array.isArray(record.items) || record.items.length === 0) {
    return { ok: false, error: "items must be a non-empty array." };
  }
  if (record.items.length > 200) {
    return { ok: false, error: "items cannot exceed 200 entries." };
  }

  const validatedItems: Array<Record<string, unknown>> = [];
  for (let i = 0; i < record.items.length; i++) {
    const rawItem = record.items[i];
    if (!rawItem || typeof rawItem !== "object") {
      return { ok: false, error: `items[${i}] must be an object.` };
    }
    const item = rawItem as Record<string, unknown>;

    const stkcod = typeof item.stkcod === "string" ? item.stkcod.trim() : "";
    if (!stkcod || stkcod.length > 40) {
      return {
        ok: false,
        error: `items[${i}].stkcod is required and must be at most 40 characters.`,
      };
    }

    const ordqty = Number(item.ordqty);
    if (!Number.isFinite(ordqty) || ordqty <= 0) {
      return {
        ok: false,
        error: `items[${i}].ordqty must be a finite number greater than 0.`,
      };
    }

    const unitpr = Number(item.unitpr);
    if (!Number.isFinite(unitpr) || unitpr < 0) {
      return {
        ok: false,
        error: `items[${i}].unitpr must be a finite number >= 0.`,
      };
    }

    if (
      item.stkdes !== undefined &&
      (typeof item.stkdes !== "string" || item.stkdes.length > 200)
    ) {
      return {
        ok: false,
        error: `items[${i}].stkdes must be a string of at most 200 characters.`,
      };
    }

    if (
      item.tqucod !== undefined &&
      (typeof item.tqucod !== "string" || item.tqucod.length > 20)
    ) {
      return {
        ok: false,
        error: `items[${i}].tqucod must be a string of at most 20 characters.`,
      };
    }

    if (
      item.disc !== undefined &&
      (typeof item.disc !== "string" || item.disc.length > 20)
    ) {
      return {
        ok: false,
        error: `items[${i}].disc must be a string of at most 20 characters.`,
      };
    }

    validatedItems.push({
      ...item,
      stkcod,
      ordqty,
      unitpr,
    });
  }

  let remarks: string[] | undefined;
  if (record.remarks !== undefined) {
    if (!Array.isArray(record.remarks)) {
      return { ok: false, error: "remarks must be an array of strings." };
    }
    if (record.remarks.length > 20) {
      return { ok: false, error: "remarks cannot exceed 20 entries." };
    }
    const validatedRemarks: string[] = [];
    for (let i = 0; i < record.remarks.length; i++) {
      const raw = record.remarks[i];
      if (typeof raw !== "string") {
        return { ok: false, error: `remarks[${i}] must be a string.` };
      }
      const trimmed = raw.trim();
      if (trimmed.length > 50) {
        return {
          ok: false,
          error: `remarks[${i}] must be at most 50 characters.`,
        };
      }
      if (trimmed) {
        validatedRemarks.push(trimmed);
      }
    }
    remarks = validatedRemarks;
  }

  return {
    ok: true,
    data: {
      cuscod,
      sodat,
      youref,
      flgvat,
      items: validatedItems,
      ...(remarks !== undefined ? { remarks } : {}),
    },
  };
}

export interface ValidatedInvoicePayload {
  rectyp: "0" | "1" | "3" | "5";
  cuscod: string;
  docdat?: string;
  youref: string;
  flgvat: string;
  sonum?: string;
  advnum?: string;
  advamt?: number;
  discamt?: number;
  paytrm?: number;
  paymentMethod?: "cash" | "cheque";
  tax?: number;
  items: Array<Record<string, unknown>>;
}

function validateLineItems(
  rawItems: unknown,
  rectyp?: "0" | "1" | "3" | "5"
): { ok: true; items: Array<Record<string, unknown>> } | { ok: false; error: string } {
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { ok: false, error: "items must be a non-empty array." };
  }
  if (rawItems.length > 200) {
    return { ok: false, error: "items cannot exceed 200 entries." };
  }

  const isDeposit = rectyp === "0";
  const validatedItems: Array<Record<string, unknown>> = [];
  for (let i = 0; i < rawItems.length; i++) {
    const rawItem = rawItems[i];
    if (!rawItem || typeof rawItem !== "object") {
      return { ok: false, error: `items[${i}] must be an object.` };
    }
    const item = rawItem as Record<string, unknown>;

    const stkcod = typeof item.stkcod === "string" ? item.stkcod.trim() : "";
    if (isDeposit) {
      if (stkcod.length > 40) {
        return {
          ok: false,
          error: `items[${i}].stkcod must be at most 40 characters.`,
        };
      }
    } else if (!stkcod || stkcod.length > 40) {
      return {
        ok: false,
        error: `items[${i}].stkcod is required and must be at most 40 characters.`,
      };
    }

    if (
      item.stkdes !== undefined &&
      (typeof item.stkdes !== "string" || item.stkdes.length > 200)
    ) {
      return {
        ok: false,
        error: `items[${i}].stkdes must be a string of at most 200 characters.`,
      };
    }
    const stkdes = typeof item.stkdes === "string" ? item.stkdes.trim() : "";
    if (isDeposit && (!stkdes || stkdes.length > 200)) {
      return {
        ok: false,
        error: `items[${i}].stkdes is required for deposit and must be at most 200 characters.`,
      };
    }

    let discamt: number | undefined;
    if (item.discamt !== undefined && item.discamt !== null && item.discamt !== "") {
      const parsedDiscamt = Number(item.discamt);
      if (!Number.isFinite(parsedDiscamt) || parsedDiscamt < 0) {
        return {
          ok: false,
          error: `items[${i}].discamt must be a finite number >= 0.`,
        };
      }
      discamt = parsedDiscamt;
    }

    let trnval: number | undefined;
    if (item.trnval !== undefined && item.trnval !== null && item.trnval !== "") {
      const parsedTrnval = Number(item.trnval);
      if (!Number.isFinite(parsedTrnval) || parsedTrnval < 0) {
        return {
          ok: false,
          error: `items[${i}].trnval must be a finite number >= 0.`,
        };
      }
      trnval = parsedTrnval;
    }

    let ordqty: number;
    let unitpr: number;
    if (isDeposit) {
      ordqty =
        item.ordqty !== undefined && item.ordqty !== null && item.ordqty !== ""
          ? Number(item.ordqty)
          : 0;
      if (!Number.isFinite(ordqty) || ordqty < 0) {
        return {
          ok: false,
          error: `items[${i}].ordqty must be a finite number >= 0.`,
        };
      }

      unitpr =
        item.unitpr !== undefined && item.unitpr !== null && item.unitpr !== ""
          ? Number(item.unitpr)
          : 0;
      if (!Number.isFinite(unitpr) || unitpr < 0) {
        return {
          ok: false,
          error: `items[${i}].unitpr must be a finite number >= 0.`,
        };
      }

      const hasValidTrnval = trnval !== undefined && trnval > 0;
      const hasValidQtyPrice = ordqty > 0 && unitpr >= 0;
      if (!hasValidTrnval && !hasValidQtyPrice) {
        return {
          ok: false,
          error: `items[${i}].trnval must be > 0 (or ordqty > 0 and unitpr >= 0) for deposit.`,
        };
      }
    } else {
      ordqty = Number(item.ordqty);
      if (!Number.isFinite(ordqty) || ordqty <= 0) {
        return {
          ok: false,
          error: `items[${i}].ordqty must be a finite number greater than 0.`,
        };
      }

      unitpr = Number(item.unitpr);
      if (!Number.isFinite(unitpr) || unitpr < 0) {
        return {
          ok: false,
          error: `items[${i}].unitpr must be a finite number >= 0.`,
        };
      }
    }

    if (
      item.tqucod !== undefined &&
      (typeof item.tqucod !== "string" || item.tqucod.length > 20)
    ) {
      return {
        ok: false,
        error: `items[${i}].tqucod must be a string of at most 20 characters.`,
      };
    }

    if (
      item.disc !== undefined &&
      (typeof item.disc !== "string" || item.disc.length > 20)
    ) {
      return {
        ok: false,
        error: `items[${i}].disc must be a string of at most 20 characters.`,
      };
    }

    validatedItems.push({
      ...item,
      stkcod,
      ordqty,
      unitpr,
      ...(discamt !== undefined ? { discamt } : {}),
      ...(trnval !== undefined ? { trnval } : {}),
    });
  }

  return { ok: true, items: validatedItems };
}

export function validateInvoicePayload(
  body: unknown
): { ok: true; data: ValidatedInvoicePayload } | { ok: false; error: string } {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Invalid request body." };
  }

  const record = body as Record<string, unknown>;
  const rawRectyp = String(record.rectyp ?? "").trim();
  if (rawRectyp !== "0" && rawRectyp !== "1" && rawRectyp !== "3" && rawRectyp !== "5") {
    return {
      ok: false,
      error: "rectyp must be '0' (Deposit), '1' (Cash Sale), '3' (Credit Sale), or '5' (Sales Return).",
    };
  }
  const rectyp = rawRectyp as "0" | "1" | "3" | "5";

  const cuscod = typeof record.cuscod === "string" ? record.cuscod.trim() : "";
  if (!cuscod || cuscod.length > 30) {
    return {
      ok: false,
      error: "cuscod is required and must be at most 30 characters.",
    };
  }

  const docdat =
    typeof record.docdat === "string" ? record.docdat.trim() : undefined;
  if (docdat !== undefined && docdat.length > 30) {
    return { ok: false, error: "docdat must be at most 30 characters." };
  }

  const youref =
    typeof record.youref === "string" ? record.youref.trim() : "";
  if (youref.length > 100) {
    return { ok: false, error: "youref must be at most 100 characters." };
  }

  const flgvat =
    typeof record.flgvat === "string" ? record.flgvat.trim() : "2";
  if (flgvat.length > 5) {
    return { ok: false, error: "flgvat must be at most 5 characters." };
  }

  const sonum =
    typeof record.sonum === "string" && record.sonum.trim()
      ? record.sonum.trim()
      : undefined;
  if (sonum !== undefined && sonum.length > 30) {
    return { ok: false, error: "sonum must be at most 30 characters." };
  }

  const advnum =
    typeof record.advnum === "string" && record.advnum.trim()
      ? record.advnum.trim()
      : undefined;
  if (advnum !== undefined && advnum.length > 30) {
    return { ok: false, error: "advnum must be at most 30 characters." };
  }

  let advamt: number | undefined;
  if (record.advamt !== undefined && record.advamt !== null && record.advamt !== "") {
    const parsedAdvamt = Number(record.advamt);
    if (!Number.isFinite(parsedAdvamt) || parsedAdvamt < 0) {
      return { ok: false, error: "advamt must be a finite number >= 0." };
    }
    advamt = parsedAdvamt;
  }

  let discamt: number | undefined;
  if (record.discamt !== undefined && record.discamt !== null && record.discamt !== "") {
    const parsedDiscamt = Number(record.discamt);
    if (!Number.isFinite(parsedDiscamt) || parsedDiscamt < 0) {
      return { ok: false, error: "discamt must be a finite number >= 0." };
    }
    discamt = parsedDiscamt;
  }

  let paytrm: number | undefined;
  if (record.paytrm !== undefined && record.paytrm !== null && record.paytrm !== "") {
    const parsedPaytrm = Number(record.paytrm);
    if (!Number.isFinite(parsedPaytrm) || parsedPaytrm < 0) {
      return { ok: false, error: "paytrm must be a finite number >= 0." };
    }
    paytrm = parsedPaytrm;
  }

  const itemsResult = validateLineItems(record.items, rectyp);
  if (!itemsResult.ok) {
    return itemsResult;
  }

  let paymentMethod: "cash" | "cheque" | undefined;
  if (record.paymentMethod !== undefined && record.paymentMethod !== null && record.paymentMethod !== "") {
    const rawPm = String(record.paymentMethod).trim().toLowerCase();
    if (rawPm !== "cash" && rawPm !== "cheque") {
      return { ok: false, error: "paymentMethod must be 'cash' or 'cheque'." };
    }
    paymentMethod = rawPm;
  }

  let tax: number | undefined;
  if (record.tax !== undefined && record.tax !== null && record.tax !== "") {
    const parsedTax = Number(record.tax);
    if (!Number.isFinite(parsedTax) || parsedTax < 0) {
      return { ok: false, error: "tax must be a finite number >= 0." };
    }
    tax = Math.round(parsedTax * 100) / 100;
  }

  return {
    ok: true,
    data: {
      rectyp,
      cuscod,
      docdat,
      youref,
      flgvat,
      sonum,
      advnum,
      advamt,
      discamt,
      paytrm,
      paymentMethod,
      ...(tax !== undefined ? { tax } : {}),
      items: itemsResult.items,
    },
  };
}

export interface ValidatedBillingPayload {
  cuscod: string;
  bildat?: string;
  appdat?: string;
  paycond: string;
  remark: string;
  docnums: string[];
}

export function validateBillingPayload(
  body: unknown
): { ok: true; data: ValidatedBillingPayload } | { ok: false; error: string } {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Invalid request body." };
  }

  const record = body as Record<string, unknown>;
  const cuscod = typeof record.cuscod === "string" ? record.cuscod.trim() : "";
  if (!cuscod || cuscod.length > 30) {
    return {
      ok: false,
      error: "cuscod is required and must be at most 30 characters.",
    };
  }

  const bildat =
    typeof record.bildat === "string" ? record.bildat.trim() : undefined;
  if (bildat !== undefined && bildat.length > 30) {
    return { ok: false, error: "bildat must be at most 30 characters." };
  }

  const appdat =
    typeof record.appdat === "string" ? record.appdat.trim() : undefined;
  if (appdat !== undefined && appdat.length > 30) {
    return { ok: false, error: "appdat must be at most 30 characters." };
  }

  const paycond =
    typeof record.paycond === "string" ? record.paycond.trim() : "";
  if (paycond.length > 100) {
    return { ok: false, error: "paycond must be at most 100 characters." };
  }

  const remark =
    typeof record.remark === "string" ? record.remark.trim() : "";
  if (remark.length > 200) {
    return { ok: false, error: "remark must be at most 200 characters." };
  }

  if (!Array.isArray(record.docnums) || record.docnums.length === 0) {
    return { ok: false, error: "docnums must be a non-empty array of strings." };
  }
  if (record.docnums.length > 200) {
    return { ok: false, error: "docnums cannot exceed 200 entries." };
  }

  const docnums: string[] = [];
  for (let i = 0; i < record.docnums.length; i++) {
    const raw = record.docnums[i];
    const docnum = typeof raw === "string" ? raw.trim() : "";
    if (!docnum || docnum.length > 30) {
      return {
        ok: false,
        error: `docnums[${i}] must be a non-empty string of at most 30 characters.`,
      };
    }
    docnums.push(docnum);
  }

  return {
    ok: true,
    data: {
      cuscod,
      bildat,
      appdat,
      paycond,
      remark,
      docnums,
    },
  };
}

export interface ValidatedReceiptItem {
  docnum: string;
  rcvamt: number;
}

export interface ValidatedReceiptPayload {
  cuscod: string;
  docdat?: string;
  bilnum?: string;
  payMethod: string;
  items: ValidatedReceiptItem[];
}

export function validateReceiptPayload(
  body: unknown
): { ok: true; data: ValidatedReceiptPayload } | { ok: false; error: string } {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Invalid request body." };
  }

  const record = body as Record<string, unknown>;
  const cuscod = typeof record.cuscod === "string" ? record.cuscod.trim() : "";
  if (!cuscod || cuscod.length > 30) {
    return {
      ok: false,
      error: "cuscod is required and must be at most 30 characters.",
    };
  }

  const docdat =
    typeof record.docdat === "string" ? record.docdat.trim() : undefined;
  if (docdat !== undefined && docdat.length > 30) {
    return { ok: false, error: "docdat must be at most 30 characters." };
  }

  const bilnum =
    typeof record.bilnum === "string" && record.bilnum.trim()
      ? record.bilnum.trim()
      : undefined;
  if (bilnum !== undefined && bilnum.length > 30) {
    return { ok: false, error: "bilnum must be at most 30 characters." };
  }

  const payMethod =
    typeof record.payMethod === "string" && record.payMethod.trim()
      ? record.payMethod.trim()
      : "cash";
  if (payMethod.length > 30) {
    return { ok: false, error: "payMethod must be at most 30 characters." };
  }

  if (!Array.isArray(record.items) || record.items.length === 0) {
    return { ok: false, error: "items must be a non-empty array." };
  }
  if (record.items.length > 200) {
    return { ok: false, error: "items cannot exceed 200 entries." };
  }

  const validatedItems: ValidatedReceiptItem[] = [];
  for (let i = 0; i < record.items.length; i++) {
    const rawItem = record.items[i];
    if (!rawItem || typeof rawItem !== "object") {
      return { ok: false, error: `items[${i}] must be an object.` };
    }
    const item = rawItem as Record<string, unknown>;

    const docnum = typeof item.docnum === "string" ? item.docnum.trim() : "";
    if (!docnum || docnum.length > 30) {
      return {
        ok: false,
        error: `items[${i}].docnum is required and must be at most 30 characters.`,
      };
    }

    const rcvamt = Number(item.rcvamt);
    if (!Number.isFinite(rcvamt) || rcvamt <= 0) {
      return {
        ok: false,
        error: `items[${i}].rcvamt must be a finite number greater than 0.`,
      };
    }

    validatedItems.push({ docnum, rcvamt });
  }

  return {
    ok: true,
    data: {
      cuscod,
      docdat,
      bilnum,
      payMethod,
      items: validatedItems,
    },
  };
}
