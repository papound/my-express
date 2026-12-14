import { NextRequest, NextResponse } from "next/server";
import { requireWriteAuth } from "@/lib/auth-guard";
import { importHeadOfficeProductsFromDbf } from "@/lib/non-vat/importer";

export async function POST(req: NextRequest) {
  const authResult = await requireWriteAuth();
  if (!authResult.authorized) return authResult.response;

  try {
    const body = await req.json().catch(() => ({}));
    const companyId = typeof body?.companyId === "string" ? body.companyId : undefined;
    const result = await importHeadOfficeProductsFromDbf(companyId);
    return NextResponse.json(result);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Import failed" },
      { status: 500 }
    );
  }
}
