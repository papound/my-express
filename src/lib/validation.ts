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

  return {
    ok: true,
    data: {
      cuscod,
      sodat,
      youref,
      flgvat,
      items: validatedItems,
    },
  };
}
