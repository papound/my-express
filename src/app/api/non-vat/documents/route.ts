import { NextRequest, NextResponse } from "next/server";
import { requireAuth, requireWriteAuth } from "@/lib/auth-guard";
import { createDocument, listDocuments } from "@/lib/non-vat/db";
import type { NonVatDocType, NonVatDocumentItem } from "@/lib/non-vat/types";

export async function GET(req: NextRequest) {
  const authResult = await requireAuth();
  if (!authResult.authorized) return authResult.response;

  const sp = req.nextUrl.searchParams;
  const rawType = sp.get("doc_type");
  const docType: NonVatDocType | undefined =
    rawType === "quotation" || rawType === "cash_sale" ? rawType : undefined;
  const q = sp.get("q") || undefined;
  const page = Number(sp.get("page") || "1") || 1;
  const limit = Number(sp.get("limit") || "25") || 25;

  return NextResponse.json(await listDocuments({ doc_type: docType, q, page, limit }));
}

export async function POST(req: NextRequest) {
  const authResult = await requireWriteAuth();
  if (!authResult.authorized) return authResult.response;

  try {
    const body = await req.json();
    const docType: NonVatDocType = body.doc_type === "quotation" ? "quotation" : "cash_sale";
    const cusCode = String(body.cus_code ?? "").trim();
    const docDate = String(body.doc_date ?? "").trim() || new Date().toISOString().slice(0, 10);
    const items = Array.isArray(body.items) ? (body.items as NonVatDocumentItem[]) : [];

    if (!cusCode) {
      return NextResponse.json({ error: "กรุณาเลือกลูกค้า" }, { status: 400 });
    }
    if (items.length === 0) {
      return NextResponse.json({ error: "กรุณาเพิ่มรายการสินค้าอย่างน้อย 1 รายการ" }, { status: 400 });
    }

    const doc = await createDocument({
      doc_num: typeof body.doc_num === "string" ? body.doc_num : undefined,
      doc_type: docType,
      doc_date: docDate,
      cus_code: cusCode,
      remark: typeof body.remark === "string" ? body.remark : "",
      promo_buy3_get1: Boolean(body.promo_buy3_get1),
      status: body.status === "draft" ? "draft" : "issued",
      items,
    });

    return NextResponse.json({ document: doc }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create document" },
      { status: 400 }
    );
  }
}
