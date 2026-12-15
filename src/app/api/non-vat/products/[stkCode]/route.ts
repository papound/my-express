import { NextRequest, NextResponse } from "next/server";
import { requireWriteAuth } from "@/lib/auth-guard";
import { deleteProduct, upsertProduct } from "@/lib/non-vat/db";

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ stkCode: string }> }
) {
  const authResult = await requireWriteAuth();
  if (!authResult.authorized) return authResult.response;

  try {
    const { stkCode } = await context.params;
    const body = await req.json();
    const description = String(body.description ?? "").trim();
    if (!description) {
      return NextResponse.json({ error: "กรุณาระบุรายละเอียดสินค้า" }, { status: 400 });
    }
    const product = await upsertProduct({
      stk_code: decodeURIComponent(stkCode),
      description,
      unit_price: Number(body.unit_price ?? 0) || 0,
      unit: String(body.unit ?? "ชิ้น"),
      source:
        body.source === "express_import" || body.source === "manual"
          ? body.source
          : undefined,
    });
    return NextResponse.json({ product });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update product" },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ stkCode: string }> }
) {
  const authResult = await requireWriteAuth();
  if (!authResult.authorized) return authResult.response;

  const { stkCode } = await context.params;
  const ok = await deleteProduct(decodeURIComponent(stkCode));
  if (!ok) {
    return NextResponse.json({ error: "Product not found" }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
