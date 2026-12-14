import { NextRequest, NextResponse } from "next/server";
import { requireWriteAuth } from "@/lib/auth-guard";
import { deleteCustomer, upsertCustomer } from "@/lib/non-vat/db";

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ cusCode: string }> }
) {
  const authResult = await requireWriteAuth();
  if (!authResult.authorized) return authResult.response;

  try {
    const { cusCode } = await context.params;
    const body = await req.json();
    const name = String(body.name ?? "").trim();
    if (!name) {
      return NextResponse.json({ error: "กรุณาระบุชื่อลูกค้า" }, { status: 400 });
    }
    const customer = await upsertCustomer({
      cus_code: decodeURIComponent(cusCode),
      customer_type: body.customer_type === "line_oa" ? "line_oa" : "walk_in",
      name,
      address: body.address ?? "",
      phone: body.phone ?? "",
      line_name: body.line_name ?? "",
      line_id: body.line_id ?? "",
      ship_name: body.ship_name ?? "",
      ship_address: body.ship_address ?? "",
      ship_phone: body.ship_phone ?? "",
    });
    return NextResponse.json({ customer });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to update customer" },
      { status: 400 }
    );
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ cusCode: string }> }
) {
  const authResult = await requireWriteAuth();
  if (!authResult.authorized) return authResult.response;

  try {
    const { cusCode } = await context.params;
    const ok = await deleteCustomer(decodeURIComponent(cusCode));
    if (!ok) {
      return NextResponse.json({ error: "Customer not found" }, { status: 404 });
    }
    return NextResponse.json({ deleted: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Cannot delete customer referenced by documents" },
      { status: 400 }
    );
  }
}
