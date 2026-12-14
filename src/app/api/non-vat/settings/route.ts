import { NextRequest, NextResponse } from "next/server";
import { requireAuth, requireWriteAuth } from "@/lib/auth-guard";
import { getCompanySettings, updateCompanySettings } from "@/lib/non-vat/db";

export async function GET() {
  const authResult = await requireAuth();
  if (!authResult.authorized) return authResult.response;
  return NextResponse.json({ settings: await getCompanySettings() });
}

export async function PUT(req: NextRequest) {
  const authResult = await requireWriteAuth();
  if (!authResult.authorized) return authResult.response;
  try {
    const body = await req.json();
    const updated = await updateCompanySettings({
      issuer_name: typeof body.issuer_name === "string" ? body.issuer_name : undefined,
      issuer_address: typeof body.issuer_address === "string" ? body.issuer_address : undefined,
      issuer_phone: typeof body.issuer_phone === "string" ? body.issuer_phone : undefined,
      cash_sale_prefix: typeof body.cash_sale_prefix === "string" ? body.cash_sale_prefix : undefined,
      quotation_prefix: typeof body.quotation_prefix === "string" ? body.quotation_prefix : undefined,
    });
    return NextResponse.json({ settings: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Invalid request" },
      { status: 400 }
    );
  }
}
