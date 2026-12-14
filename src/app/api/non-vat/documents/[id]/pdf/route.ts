import { NextRequest, NextResponse } from "next/server";
import { requireAuth } from "@/lib/auth-guard";
import { getCompanySettings, getDocumentById } from "@/lib/non-vat/db";
import { buildNonVatPdfHtml } from "@/lib/pdf/nonVatTemplate";
import { renderHtmlToPdf } from "@/lib/pdf/renderer";

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const authResult = await requireAuth();
  if (!authResult.authorized) return authResult.response;

  try {
    const { id } = await context.params;
    const doc = await getDocumentById(Number(id));
    if (!doc) {
      return NextResponse.json({ error: "Document not found" }, { status: 404 });
    }
    const settings = await getCompanySettings();
    const html = buildNonVatPdfHtml(doc, settings);
    const pdfBuffer = await renderHtmlToPdf(html);

    return new NextResponse(Buffer.from(pdfBuffer), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `inline; filename="${encodeURIComponent(doc.doc_num)}.pdf"`,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "PDF generation failed" },
      { status: 500 }
    );
  }
}
