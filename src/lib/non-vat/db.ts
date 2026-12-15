import fs from "fs";
import path from "path";
import { DatabaseSync } from "node:sqlite";
import { getActiveCompanyId } from "@/lib/dbf/company-context";
import { calculateBuy3Get1Discount } from "./promo";
import type {
  NonVatCompanySettings,
  NonVatCustomer,
  NonVatCustomerType,
  NonVatDocStatus,
  NonVatDocType,
  NonVatDocument,
  NonVatDocumentItem,
  NonVatProduct,
} from "./types";

const dbInstances = new Map<string, DatabaseSync>();

export function getNonVatDataRoot(): string {
  const configured = process.env.NON_VAT_DATA_ROOT?.trim();
  if (configured) return path.resolve(configured);
  return path.resolve(process.cwd(), "data", "non-vat");
}

export function getNonVatDbPath(companyId = "ThongTha"): string {
  const configured = process.env.NON_VAT_DB_PATH?.trim();
  if (configured) return path.resolve(configured);
  const safeCompany = companyId.replace(/[^a-zA-Z0-9._-]/g, "_") || "ThongTha";
  return path.join(getNonVatDataRoot(), safeCompany, "non-vat", "non-vat.db");
}

export async function resolveActiveNonVatDbPath(): Promise<string> {
  const configured = process.env.NON_VAT_DB_PATH?.trim();
  if (configured) return path.resolve(configured);
  const companyId = await getActiveCompanyId();
  return getNonVatDbPath(companyId);
}

function getThaiYearMonthPrefix(): string {
  const now = new Date();
  const beYear = (now.getFullYear() + 543) % 100;
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  return `${String(beYear).padStart(2, "0")}${mm}`;
}

export function getNonVatDb(dbPath = getNonVatDbPath()): DatabaseSync {
  const cached = dbInstances.get(dbPath);
  if (cached) return cached;

  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA foreign_keys = ON;");
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA busy_timeout = 5000;");

  db.exec(`
    CREATE TABLE IF NOT EXISTS company_settings (
      id INTEGER PRIMARY KEY CHECK (id = 1),
      issuer_name TEXT NOT NULL,
      issuer_address TEXT NOT NULL DEFAULT '',
      issuer_phone TEXT NOT NULL DEFAULT '',
      cash_sale_prefix TEXT NOT NULL DEFAULT '6906',
      cash_sale_seq INTEGER NOT NULL DEFAULT 0,
      quotation_prefix TEXT NOT NULL DEFAULT 'QT6906',
      quotation_seq INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS customers (
      cus_code TEXT PRIMARY KEY,
      customer_type TEXT NOT NULL CHECK (customer_type IN ('line_oa', 'walk_in')),
      name TEXT NOT NULL,
      address TEXT NOT NULL DEFAULT '',
      phone TEXT NOT NULL DEFAULT '',
      line_name TEXT NOT NULL DEFAULT '',
      line_id TEXT NOT NULL DEFAULT '',
      ship_name TEXT NOT NULL DEFAULT '',
      ship_address TEXT NOT NULL DEFAULT '',
      ship_phone TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS products (
      stk_code TEXT PRIMARY KEY,
      description TEXT NOT NULL,
      unit_price REAL NOT NULL DEFAULT 0,
      unit TEXT NOT NULL DEFAULT 'ชิ้น',
      source TEXT NOT NULL DEFAULT 'manual',
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS documents (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doc_num TEXT UNIQUE NOT NULL,
      doc_type TEXT NOT NULL CHECK (doc_type IN ('quotation', 'cash_sale')),
      doc_date TEXT NOT NULL,
      cus_code TEXT NOT NULL,
      remark TEXT NOT NULL DEFAULT '',
      total_amount REAL NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'issued' CHECK (status IN ('draft', 'issued', 'converted', 'cancelled')),
      converted_from TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (cus_code) REFERENCES customers(cus_code) ON UPDATE CASCADE
    );

    CREATE TABLE IF NOT EXISTS document_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      doc_id INTEGER NOT NULL,
      seq_num INTEGER NOT NULL,
      stk_code TEXT NOT NULL DEFAULT '',
      description TEXT NOT NULL,
      quantity REAL NOT NULL DEFAULT 1,
      unit_price REAL NOT NULL DEFAULT 0,
      amount REAL NOT NULL DEFAULT 0,
      FOREIGN KEY (doc_id) REFERENCES documents(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_non_vat_customers_type ON customers(customer_type);
    CREATE INDEX IF NOT EXISTS idx_non_vat_docs_type_date ON documents(doc_type, doc_date DESC);
    CREATE INDEX IF NOT EXISTS idx_non_vat_doc_items_doc_id ON document_items(doc_id, seq_num);
  `);

  const docCols = (db.prepare("PRAGMA table_info(documents)").all() as Array<{ name: string }>).map(
    (c) => c.name
  );
  if (!docCols.includes("promo_buy3_get1")) {
    db.exec("ALTER TABLE documents ADD COLUMN promo_buy3_get1 INTEGER NOT NULL DEFAULT 0;");
  }
  if (!docCols.includes("discount_amount")) {
    db.exec("ALTER TABLE documents ADD COLUMN discount_amount REAL NOT NULL DEFAULT 0;");
  }

  const itemCols = (db.prepare("PRAGMA table_info(document_items)").all() as Array<{ name: string }>).map(
    (c) => c.name
  );
  if (!itemCols.includes("unit")) {
    db.exec("ALTER TABLE document_items ADD COLUMN unit TEXT NOT NULL DEFAULT '';");
  }

  const existing = db.prepare("SELECT id FROM company_settings WHERE id = 1").get();
  if (!existing) {
    const ym = getThaiYearMonthPrefix();
    db.prepare(
      `INSERT INTO company_settings (
        id, issuer_name, issuer_address, issuer_phone,
        cash_sale_prefix, cash_sale_seq, quotation_prefix, quotation_seq, updated_at
      ) VALUES (1, ?, '', '', ?, 0, ?, 0, ?)`
    ).run("นายประชา นาควังศาตร์", ym, `QT${ym}`, new Date().toISOString());
  }

  dbInstances.set(dbPath, db);
  return db;
}

export async function getActiveNonVatDb(): Promise<DatabaseSync> {
  const dbPath = await resolveActiveNonVatDbPath();
  return getNonVatDb(dbPath);
}

function getCompanySettingsWithDb(db: DatabaseSync): NonVatCompanySettings {
  return db.prepare("SELECT * FROM company_settings WHERE id = 1").get() as unknown as NonVatCompanySettings;
}

export async function getCompanySettings(): Promise<NonVatCompanySettings> {
  const db = await getActiveNonVatDb();
  return getCompanySettingsWithDb(db);
}

export async function updateCompanySettings(
  patch: Partial<Omit<NonVatCompanySettings, "id" | "updated_at">>
): Promise<NonVatCompanySettings> {
  const db = await getActiveNonVatDb();
  const current = getCompanySettingsWithDb(db);
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE company_settings SET
      issuer_name = ?,
      issuer_address = ?,
      issuer_phone = ?,
      cash_sale_prefix = ?,
      cash_sale_seq = ?,
      quotation_prefix = ?,
      quotation_seq = ?,
      updated_at = ?
    WHERE id = 1`
  ).run(
    patch.issuer_name ?? current.issuer_name,
    patch.issuer_address ?? current.issuer_address,
    patch.issuer_phone ?? current.issuer_phone,
    patch.cash_sale_prefix ?? current.cash_sale_prefix,
    patch.cash_sale_seq ?? current.cash_sale_seq,
    patch.quotation_prefix ?? current.quotation_prefix,
    patch.quotation_seq ?? current.quotation_seq,
    now
  );
  return getCompanySettingsWithDb(db);
}

function nextDocumentNumberWithDb(db: DatabaseSync, docType: NonVatDocType): string {
  const settings = getCompanySettingsWithDb(db);
  const seqCol = docType === "cash_sale" ? "cash_sale_seq" : "quotation_seq";
  const prefix = docType === "cash_sale" ? settings.cash_sale_prefix : settings.quotation_prefix;
  let nextSeq = (docType === "cash_sale" ? settings.cash_sale_seq : settings.quotation_seq) + 1;

  let candidate = `${prefix}${String(nextSeq).padStart(3, "0")}`;
  while (db.prepare("SELECT 1 FROM documents WHERE doc_num = ?").get(candidate)) {
    nextSeq += 1;
    candidate = `${prefix}${String(nextSeq).padStart(3, "0")}`;
  }

  db.prepare(`UPDATE company_settings SET ${seqCol} = ?, updated_at = ? WHERE id = 1`).run(
    nextSeq,
    new Date().toISOString()
  );
  return candidate;
}

export async function nextDocumentNumber(docType: NonVatDocType): Promise<string> {
  const db = await getActiveNonVatDb();
  return nextDocumentNumberWithDb(db, docType);
}

function nextCustomerCodeWithDb(db: DatabaseSync, customerType: NonVatCustomerType): string {
  const prefix = customerType === "line_oa" ? "LN-" : "WI-";
  const rows = db
    .prepare("SELECT cus_code FROM customers WHERE cus_code LIKE ?")
    .all(`${prefix}%`) as Array<{ cus_code: string }>;

  let maxNum = 0;
  for (const r of rows) {
    const num = parseInt(r.cus_code.slice(prefix.length), 10);
    if (!Number.isNaN(num) && num > maxNum) maxNum = num;
  }
  return `${prefix}${String(maxNum + 1).padStart(4, "0")}`;
}

export async function nextCustomerCode(customerType: NonVatCustomerType): Promise<string> {
  const db = await getActiveNonVatDb();
  return nextCustomerCodeWithDb(db, customerType);
}

export async function listCustomers(opts?: {
  type?: string;
  q?: string;
  page?: number;
  limit?: number;
}): Promise<{ items: NonVatCustomer[]; total: number; page: number; totalPages: number }> {
  const db = await getActiveNonVatDb();
  const page = Math.max(1, opts?.page ?? 1);
  const limit = Math.max(1, Math.min(10000, opts?.limit ?? 25));
  const clauses: string[] = [];
  const params: Array<string | number> = [];

  if (opts?.type === "line_oa" || opts?.type === "walk_in") {
    clauses.push("customer_type = ?");
    params.push(opts.type);
  }
  if (opts?.q?.trim()) {
    const like = `%${opts.q.trim().toLowerCase()}%`;
    clauses.push(
      "(LOWER(cus_code) LIKE ? OR LOWER(name) LIKE ? OR LOWER(line_name) LIKE ? OR LOWER(line_id) LIKE ? OR LOWER(phone) LIKE ?)"
    );
    params.push(like, like, like, like, like);
  }

  const whereSql = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const countRow = db
    .prepare(`SELECT COUNT(*) AS cnt FROM customers ${whereSql}`)
    .get(...params) as { cnt: number };
  const total = countRow.cnt;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const offset = (page - 1) * limit;

  const items = db
    .prepare(`SELECT * FROM customers ${whereSql} ORDER BY updated_at DESC, cus_code ASC LIMIT ? OFFSET ?`)
    .all(...params, limit, offset) as unknown as NonVatCustomer[];

  return { items, total, page, totalPages };
}

export async function upsertCustomer(input: {
  cus_code?: string;
  customer_type: NonVatCustomerType;
  name: string;
  address?: string;
  phone?: string;
  line_name?: string;
  line_id?: string;
  ship_name?: string;
  ship_address?: string;
  ship_phone?: string;
}): Promise<NonVatCustomer> {
  const db = await getActiveNonVatDb();
  const now = new Date().toISOString();
  const cusCode = input.cus_code?.trim() || nextCustomerCodeWithDb(db, input.customer_type);

  db.prepare(
    `INSERT INTO customers (
      cus_code, customer_type, name, address, phone,
      line_name, line_id, ship_name, ship_address, ship_phone, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(cus_code) DO UPDATE SET
      customer_type = excluded.customer_type,
      name = excluded.name,
      address = excluded.address,
      phone = excluded.phone,
      line_name = excluded.line_name,
      line_id = excluded.line_id,
      ship_name = excluded.ship_name,
      ship_address = excluded.ship_address,
      ship_phone = excluded.ship_phone,
      updated_at = excluded.updated_at`
  ).run(
    cusCode,
    input.customer_type,
    input.name.trim(),
    (input.address ?? "").trim(),
    (input.phone ?? "").trim(),
    (input.line_name ?? "").trim(),
    (input.line_id ?? "").trim(),
    (input.ship_name ?? "").trim(),
    (input.ship_address ?? "").trim(),
    (input.ship_phone ?? "").trim(),
    now,
    now
  );

  return db.prepare("SELECT * FROM customers WHERE cus_code = ?").get(cusCode) as unknown as NonVatCustomer;
}

export async function deleteCustomer(cusCode: string): Promise<boolean> {
  const db = await getActiveNonVatDb();
  const res = db.prepare("DELETE FROM customers WHERE cus_code = ?").run(cusCode);
  return res.changes > 0;
}

export async function listProducts(opts?: {
  q?: string;
  page?: number;
  limit?: number;
}): Promise<{ items: NonVatProduct[]; total: number; page: number; totalPages: number }> {
  const db = await getActiveNonVatDb();
  const page = Math.max(1, opts?.page ?? 1);
  const limit = Math.max(1, Math.min(10000, opts?.limit ?? 25));
  const clauses: string[] = [];
  const params: Array<string | number> = [];

  if (opts?.q?.trim()) {
    const like = `%${opts.q.trim().toLowerCase()}%`;
    clauses.push("(LOWER(stk_code) LIKE ? OR LOWER(description) LIKE ? OR LOWER(unit) LIKE ?)");
    params.push(like, like, like);
  }

  const whereSql = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const countRow = db
    .prepare(`SELECT COUNT(*) AS cnt FROM products ${whereSql}`)
    .get(...params) as { cnt: number };
  const total = countRow.cnt;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const offset = (page - 1) * limit;

  const items = db
    .prepare(`SELECT * FROM products ${whereSql} ORDER BY stk_code ASC LIMIT ? OFFSET ?`)
    .all(...params, limit, offset) as unknown as NonVatProduct[];

  return { items, total, page, totalPages };
}

export async function upsertProduct(input: {
  stk_code: string;
  description: string;
  unit_price: number;
  unit?: string;
  source?: "express_import" | "manual";
}): Promise<NonVatProduct> {
  const db = await getActiveNonVatDb();
  const now = new Date().toISOString();
  const code = input.stk_code.trim();
  db.prepare(
    `INSERT INTO products (stk_code, description, unit_price, unit, source, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(stk_code) DO UPDATE SET
       description = excluded.description,
       unit_price = excluded.unit_price,
       unit = excluded.unit,
       ${input.source !== undefined ? "source = excluded.source," : ""}
       updated_at = excluded.updated_at`
  ).run(
    code,
    input.description.trim(),
    Number(input.unit_price) || 0,
    (input.unit ?? "ชิ้น").trim() || "ชิ้น",
    input.source ?? "manual",
    now
  );
  return db.prepare("SELECT * FROM products WHERE stk_code = ?").get(code) as unknown as NonVatProduct;
}

export async function deleteProduct(stkCode: string): Promise<boolean> {
  const db = await getActiveNonVatDb();
  const res = db.prepare("DELETE FROM products WHERE stk_code = ?").run(stkCode);
  return res.changes > 0;
}

export async function listDocuments(opts?: {
  doc_type?: NonVatDocType;
  q?: string;
  page?: number;
  limit?: number;
}): Promise<{ items: NonVatDocument[]; total: number; page: number; totalPages: number }> {
  const db = await getActiveNonVatDb();
  const page = Math.max(1, opts?.page ?? 1);
  const limit = Math.max(1, Math.min(2000, opts?.limit ?? 25));
  const clauses: string[] = [];
  const params: Array<string | number> = [];

  if (opts?.doc_type === "quotation" || opts?.doc_type === "cash_sale") {
    clauses.push("d.doc_type = ?");
    params.push(opts.doc_type);
  }
  if (opts?.q?.trim()) {
    const like = `%${opts.q.trim().toLowerCase()}%`;
    clauses.push(
      "(LOWER(d.doc_num) LIKE ? OR LOWER(d.cus_code) LIKE ? OR LOWER(COALESCE(c.name, '')) LIKE ? OR LOWER(d.remark) LIKE ?)"
    );
    params.push(like, like, like, like);
  }

  const whereSql = clauses.length ? `WHERE ${clauses.join(" AND ")}` : "";
  const countRow = db
    .prepare(
      `SELECT COUNT(*) AS cnt FROM documents d LEFT JOIN customers c ON c.cus_code = d.cus_code ${whereSql}`
    )
    .get(...params) as { cnt: number };
  const total = countRow.cnt;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const offset = (page - 1) * limit;

  const items = db
    .prepare(
      `SELECT d.*,
              c.name AS customer_name,
              c.address AS customer_address,
              c.phone AS customer_phone,
              c.customer_type AS customer_type
       FROM documents d
       LEFT JOIN customers c ON c.cus_code = d.cus_code
       ${whereSql}
       ORDER BY d.doc_date DESC, d.id DESC
       LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset) as unknown as NonVatDocument[];

  return { items, total, page, totalPages };
}

function getDocumentByIdWithDb(db: DatabaseSync, id: number): NonVatDocument | null {
  const doc = db
    .prepare(
      `SELECT d.*,
              c.name AS customer_name,
              c.address AS customer_address,
              c.phone AS customer_phone,
              c.customer_type AS customer_type
       FROM documents d
       LEFT JOIN customers c ON c.cus_code = d.cus_code
       WHERE d.id = ?`
    )
    .get(id) as unknown as NonVatDocument | undefined;
  if (!doc) return null;

  const items = db
    .prepare("SELECT * FROM document_items WHERE doc_id = ? ORDER BY seq_num ASC, id ASC")
    .all(id) as unknown as NonVatDocumentItem[];

  return { ...doc, items };
}

export async function getDocumentById(id: number): Promise<NonVatDocument | null> {
  const db = await getActiveNonVatDb();
  return getDocumentByIdWithDb(db, id);
}

function normalizeItems(
  db: DatabaseSync,
  items: NonVatDocumentItem[],
  promoBuy3Get1: boolean
): {
  normalized: NonVatDocumentItem[];
  discountAmount: number;
  totalAmount: number;
} {
  const lookupProductUnit = db.prepare("SELECT unit FROM products WHERE stk_code = ?");
  let subtotal = 0;
  const normalized = items.map((item, idx) => {
    const stkCode = (item.stk_code ?? "").trim();
    let unit = (item.unit ?? "").trim();
    if (!unit && stkCode) {
      const prod = lookupProductUnit.get(stkCode) as { unit?: string } | undefined;
      if (prod?.unit) unit = prod.unit.trim();
    }
    const qty = Number(item.quantity) || 0;
    const price = Number(item.unit_price) || 0;
    const amount = Math.round(qty * price * 100) / 100;
    subtotal += amount;
    return {
      seq_num: idx + 1,
      stk_code: stkCode,
      unit,
      description: item.description.trim(),
      quantity: qty,
      unit_price: price,
      amount,
    };
  });
  const promo = calculateBuy3Get1Discount(normalized, promoBuy3Get1);
  const totalAmount = Math.max(0, Math.round((subtotal - promo.discountAmount) * 100) / 100);
  return { normalized, discountAmount: promo.discountAmount, totalAmount };
}

function createDocumentWithDb(db: DatabaseSync, input: {
  doc_num?: string;
  doc_type: NonVatDocType;
  doc_date: string;
  cus_code: string;
  remark?: string;
  promo_buy3_get1?: boolean;
  status?: NonVatDocStatus;
  converted_from?: string | null;
  items: NonVatDocumentItem[];
}): NonVatDocument {
  const now = new Date().toISOString();
  const docNum = input.doc_num?.trim() || nextDocumentNumberWithDb(db, input.doc_type);
  const promoEnabled = Boolean(input.promo_buy3_get1);
  const { normalized, discountAmount, totalAmount } = normalizeItems(db, input.items, promoEnabled);

  db.exec("BEGIN;");
  try {
    const info = db
      .prepare(
        `INSERT INTO documents (
          doc_num, doc_type, doc_date, cus_code, remark, promo_buy3_get1, discount_amount, total_amount, status, converted_from, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        docNum,
        input.doc_type,
        input.doc_date,
        input.cus_code,
        (input.remark ?? "").trim(),
        promoEnabled ? 1 : 0,
        discountAmount,
        totalAmount,
        input.status ?? "issued",
        input.converted_from ?? null,
        now,
        now
      );

    const docId = Number(info.lastInsertRowid);
    const insertItem = db.prepare(
      `INSERT INTO document_items (doc_id, seq_num, stk_code, unit, description, quantity, unit_price, amount)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const item of normalized) {
      insertItem.run(
        docId,
        item.seq_num,
        item.stk_code ?? "",
        item.unit ?? "",
        item.description,
        item.quantity,
        item.unit_price,
        item.amount
      );
    }
    db.exec("COMMIT;");
    return getDocumentByIdWithDb(db, docId)!;
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }
}

export async function createDocument(input: Parameters<typeof createDocumentWithDb>[1]): Promise<NonVatDocument> {
  const db = await getActiveNonVatDb();
  return createDocumentWithDb(db, input);
}

export async function updateDocument(
  id: number,
  input: {
    doc_num?: string;
    doc_date: string;
    cus_code: string;
    remark?: string;
    promo_buy3_get1?: boolean;
    status?: NonVatDocStatus;
    items: NonVatDocumentItem[];
  }
): Promise<NonVatDocument | null> {
  const db = await getActiveNonVatDb();
  const existing = getDocumentByIdWithDb(db, id);
  if (!existing) return null;

  const now = new Date().toISOString();
  const promoEnabled =
    input.promo_buy3_get1 !== undefined
      ? Boolean(input.promo_buy3_get1)
      : Boolean(existing.promo_buy3_get1);
  const { normalized, discountAmount, totalAmount } = normalizeItems(db, input.items, promoEnabled);

  db.exec("BEGIN;");
  try {
    db.prepare(
      `UPDATE documents SET
        doc_num = ?,
        doc_date = ?,
        cus_code = ?,
        remark = ?,
        promo_buy3_get1 = ?,
        discount_amount = ?,
        total_amount = ?,
        status = ?,
        updated_at = ?
      WHERE id = ?`
    ).run(
      input.doc_num?.trim() || existing.doc_num,
      input.doc_date,
      input.cus_code,
      (input.remark ?? "").trim(),
      promoEnabled ? 1 : 0,
      discountAmount,
      totalAmount,
      input.status ?? existing.status,
      now,
      id
    );

    db.prepare("DELETE FROM document_items WHERE doc_id = ?").run(id);
    const insertItem = db.prepare(
      `INSERT INTO document_items (doc_id, seq_num, stk_code, unit, description, quantity, unit_price, amount)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    );
    for (const item of normalized) {
      insertItem.run(
        id,
        item.seq_num,
        item.stk_code ?? "",
        item.unit ?? "",
        item.description,
        item.quantity,
        item.unit_price,
        item.amount
      );
    }
    db.exec("COMMIT;");
    return getDocumentByIdWithDb(db, id);
  } catch (err) {
    db.exec("ROLLBACK;");
    throw err;
  }
}

export async function deleteDocument(id: number): Promise<boolean> {
  const db = await getActiveNonVatDb();
  const res = db.prepare("DELETE FROM documents WHERE id = ?").run(id);
  return res.changes > 0;
}

export async function convertQuotationToCashSale(quotationId: number, docDate?: string): Promise<NonVatDocument> {
  const db = await getActiveNonVatDb();
  const qt = getDocumentByIdWithDb(db, quotationId);
  if (!qt) {
    throw new Error("Quotation not found");
  }
  if (qt.doc_type !== "quotation") {
    throw new Error("Only quotations can be converted to cash sales");
  }

  const today = docDate || new Date().toISOString().slice(0, 10);
  const cashSale = createDocumentWithDb(db, {
    doc_type: "cash_sale",
    doc_date: today,
    cus_code: qt.cus_code,
    remark: qt.remark,
    promo_buy3_get1: Boolean(qt.promo_buy3_get1),
    status: "issued",
    converted_from: qt.doc_num,
    items: qt.items ?? [],
  });

  db.prepare("UPDATE documents SET status = 'converted', updated_at = ? WHERE id = ?").run(
    new Date().toISOString(),
    quotationId
  );

  return cashSale;
}
