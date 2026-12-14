import { NextRequest, NextResponse } from "next/server";
import { requireAuth, requireWriteAuth } from "@/lib/auth-guard";
import { listProducts, upsertProduct } from "@/lib/non-vat/db";

export async function GET(req: NextRequest) {
  const authResult = await requireAuth();
  if (!authResult.authorized) return authResult.response;

  const sp = req.nextUrl.searchParams;
  const q = sp.get("q") || undefined;
  const page = Number(sp.get("page") || "1") || 1;
  const limit = Number(sp.get("limit") || "25") || 25;

  return NextResponse.json(await listProducts({ q, page, limit }));
}

export async function POST(req: NextRequest) {
  const authResult = await requireWriteAuth();
  if (!authResult.authorized) return authResult.response;

  try {
    const body = await req.json();
    const stkCode = String(body.stk_code ?? "").trim();
    const description = String(body.description ?? "").trim();
    if (!stkCode || !description) {
      return NextResponse.json({ error: "กรุณาระบุรหัสและรายละเอียดสินค้า" }, { status: 400 });
    }
    const product = await upsertProduct({
      stk_code: stkCode,
      description,
      unit_price: Number(body.unit_price ?? 0) || 0,
      unit: String(body.unit ?? "ชิ้น"),
      source: "manual",
    });
    return NextResponse.json({ product }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save product" },
      { status: 400 }
    );
  }
}
