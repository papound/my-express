import { NextRequest, NextResponse } from "next/server";
import { requireAuth, requireWriteAuth } from "@/lib/auth-guard";
import { deleteDocument, getDocumentById, updateDocument } from "@/lib/non-vat/db";
import type { NonVatDocumentItem } from "@/lib/non-vat/types";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuth();
  if (!authResult.authorized) return authResult.response;

  const { id } = await context.params;
  const doc = await getDocumentById(Number(id));
  if (!doc) {
    return NextResponse.json({ error: "Document not found" }, { status: 404 });
  }
  return NextResponse.json({ document: doc });
}

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireWriteAuth();
  if (!authResult.authorized) return authResult.response;

  try {
    const { id } = await context.params;
    const body = await req.json();
    const cusCode = String(body.cus_code ?? "").trim();
    const docDate = String(body.doc_date ?? "").trim();
    const items = Array.isArray(body.items) ? (body.items as NonVatDocumentItem[]) : [];

    if (!cusCode || !docDate || items.length === 0) {
      return NextResponse.json({ error: "ข้อมูลเอกสารไม่ครบถ้วน" }, { status: 400 });
    }

    const updated = await updateDocument(Number(id), {
      doc_num: typeof body.doc_num === "string" ? body.doc_num : undefined,
      doc_date: docDate,
      cus_code: cusCode,
      remark: typeof body.remark === "string" ? body.remark : "",
      promo_buy3_get1: body.promo_buy3_get1 !== undefined ? Boolean(body.promo_buy3_get1) : undefined,
      status: body.status,
      items,
    });
    if (!updated) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }
    return NextResponse.json({ document: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update document" },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireWriteAuth();
  if (!authResult.authorized) return authResult.response;

  const { id } = await context.params;
  const ok = await deleteDocument(Number(id));
  if (!ok) {
    return NextResponse.json({ error: "Document not found" }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
