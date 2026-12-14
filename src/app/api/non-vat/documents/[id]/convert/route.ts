import { NextRequest, NextResponse } from "next/server";
import { requireWriteAuth } from "@/lib/auth-guard";
import { convertQuotationToCashSale } from "@/lib/non-vat/db";

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireWriteAuth();
  if (!authResult.authorized) return authResult.response;

  try {
    const { id } = await context.params;
    const body = await req.json().catch(() => ({}));
    const docDate = typeof body?.doc_date === "string" ? body.doc_date : undefined;
    const cashSale = await convertQuotationToCashSale(Number(id), docDate);
    return NextResponse.json({ document: cashSale }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Conversion failed" },
      { status: 400 }
    );
  }
}
