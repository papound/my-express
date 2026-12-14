import { NextRequest, NextResponse } from "next/server";
import { requireAuth, requireWriteAuth } from "@/lib/auth-guard";
import { listCustomers, upsertCustomer } from "@/lib/non-vat/db";

export async function GET(req: NextRequest) {
  const authResult = await requireAuth();
  if (!authResult.authorized) return authResult.response;

  const sp = req.nextUrl.searchParams;
  const type = sp.get("type") || undefined;
  const q = sp.get("q") || undefined;
  const page = Number(sp.get("page") || "1") || 1;
  const limit = Number(sp.get("limit") || "25") || 25;

  return NextResponse.json(await listCustomers({ type, q, page, limit }));
}

export async function POST(req: NextRequest) {
  const authResult = await requireWriteAuth();
  if (!authResult.authorized) return authResult.response;

  try {
    const body = await req.json();
    const customerType = body.customer_type === "line_oa" ? "line_oa" : "walk_in";
    const name = String(body.name ?? "").trim();
    if (!name) {
      return NextResponse.json({ error: "กรุณาระบุชื่อลูกค้า" }, { status: 400 });
    }
    const customer = await upsertCustomer({
      cus_code: typeof body.cus_code === "string" ? body.cus_code : undefined,
      customer_type: customerType,
      name,
      address: body.address ?? "",
      phone: body.phone ?? "",
      line_name: body.line_name ?? "",
      line_id: body.line_id ?? "",
      ship_name: body.ship_name ?? "",
      ship_address: body.ship_address ?? "",
      ship_phone: body.ship_phone ?? "",
    });
    return NextResponse.json({ customer }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to save customer" },
      { status: 400 }
    );
  }
}
