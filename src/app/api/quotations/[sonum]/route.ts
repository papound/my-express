import { readAll, cleanStr, cleanNum, cleanDate } from "@/lib/dbf/reader";
import { triggerExpressQuotationWrite } from "@/lib/jenkins/express-write";
import { requireAuth, requireWriteAuth } from "@/lib/auth-guard";
import { validateQuotationPayload } from "@/lib/validation";
import { NextResponse } from "next/server";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ sonum: string }> }
) {
  const authResult = await requireAuth();
  if (!authResult.authorized) return authResult.response;

  try {
    const { sonum } = await params;
    const soNum = decodeURIComponent(sonum).trim();

    const [rawSo, rawMas, rawSoIt, rawInfo, rawRm, rawTab, rawArtrn] = await Promise.all([
      readAll<Record<string, unknown>>("OESO"),
      readAll<Record<string, unknown>>("ARMAS"),
      readAll<Record<string, unknown>>("OESOIT"),
      readAll<Record<string, unknown>>("ISINFO"),
      readAll<Record<string, unknown>>("ARTRNRM"),
      readAll<Record<string, unknown>>("ISTAB"),
      readAll<Record<string, unknown>>("ARTRN"),
    ]);

    const header = rawSo.find((r) => cleanStr(r.SONUM) === soNum);
    if (!header) {
      return NextResponse.json(
        { error: `ไม่พบใบเสนอราคาเลขที่ ${soNum}` },
        { status: 404 }
      );
    }

    const cuscod = cleanStr(header.CUSCOD);
    const customer = rawMas.find((r) => cleanStr(r.CUSCOD) === cuscod);

    // Build unit map from ISTAB (TABTYP = "20")
    const unitMap = new Map<string, string>();
    rawTab
      .filter((r) => cleanStr(r.TABTYP) === "20")
      .forEach((r) => {
        const code = cleanStr(r.TYPCOD);
        const name = cleanStr(r.SHORTNAM) || cleanStr(r.TYPDES);
        if (code && name) unitMap.set(code, name);
      });

    const remarks = rawRm
      .filter((r) => cleanStr(r.DOCNUM) === soNum)
      .map((r) => ({
        SEQNUM: cleanStr(r.SEQNUM),
        REMARK: cleanStr(r.REMARK),
      }))
      .sort((a, b) => a.SEQNUM.localeCompare(b.SEQNUM));

    const items = rawSoIt
      .filter((r) => cleanStr(r.SONUM) === soNum)
      .map((r) => ({
        STKCOD: cleanStr(r.STKCOD),
        STKDES: cleanStr(r.STKDES),
        SEQNUM: cleanStr(r.SEQNUM),
        ORDQTY: cleanNum(r.ORDQTY),
        REMQTY: cleanNum(r.REMQTY),
        TQUCOD: unitMap.get(cleanStr(r.TQUCOD)) || cleanStr(r.TQUCOD),
        UNITPR: cleanNum(r.UNITPR),
        DISC: cleanStr(r.DISC),
        DISCAMT: cleanNum(r.DISCAMT),
        TRNVAL: cleanNum(r.TRNVAL),
      }))
      .sort((a, b) => parseInt(a.SEQNUM || "0", 10) - parseInt(b.SEQNUM || "0", 10));

    const companyRaw = rawInfo[0];
    const company = companyRaw
      ? {
          THINAM: cleanStr(companyRaw.THINAM),
          ADDR01: cleanStr(companyRaw.ADDR01),
          ADDR02: cleanStr(companyRaw.ADDR02),
          TELNUM: cleanStr(companyRaw.TELNUM),
          TAXID: cleanStr(companyRaw.TAXID),
        }
      : null;

    const quotation = {
      SONUM: cleanStr(header.SONUM),
      SODAT: cleanDate(header.SODAT),
      CUSCOD: cuscod,
      SLMCOD: cleanStr(header.SLMCOD),
      YOUREF: cleanStr(header.YOUREF),
      PAYTRM: cleanNum(header.PAYTRM),
      DLVDAT: cleanDate(header.DLVDAT),
      AMOUNT: cleanNum(header.AMOUNT),
      DISC: cleanStr(header.DISC),
      DISCAMT: cleanNum(header.DISCAMT),
      VATAMT: cleanNum(header.VATAMT),
      NETAMT: cleanNum(header.NETAMT),
      TOTAL: cleanNum(header.TOTAL),
      VATRAT: cleanNum(header.VATRAT),
      DOCSTAT: cleanStr(header.DOCSTAT),
    };

    const customerData = customer
      ? {
          CUSNAM: cleanStr(customer.CUSNAM),
          PRENAM: cleanStr(customer.PRENAM),
          ADDR01: cleanStr(customer.ADDR01),
          ADDR02: cleanStr(customer.ADDR02),
          ADDR03: cleanStr(customer.ADDR03),
          ZIPCOD: cleanStr(customer.ZIPCOD),
          TELNUM: cleanStr(customer.TELNUM),
          TAXID: cleanStr(customer.TAXID),
          ORGNUM: cleanNum(customer.ORGNUM),
        }
      : null;

    const linkedInvoices = rawArtrn
      .filter((r) => cleanStr(r.SONUM) === soNum)
      .map((r) => ({
        DOCNUM: cleanStr(r.DOCNUM),
        DOCDAT: cleanDate(r.DOCDAT),
        RECTYP: cleanStr(r.RECTYP),
        NETAMT: cleanNum(r.NETAMT),
        DOCSTAT: cleanStr(r.DOCSTAT),
        BILNUM: cleanStr(r.BILNUM),
      }))
      .sort((a, b) => (b.DOCDAT?.getTime() ?? 0) - (a.DOCDAT?.getTime() ?? 0));

    return NextResponse.json({
      quotation,
      customer: customerData,
      items,
      remarks,
      company,
      invoices: linkedInvoices,
    });
  } catch (err) {
    console.error("GET /api/quotations/[sonum] error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดรายละเอียดใบเสนอราคาได้", detail: String(err) },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ sonum: string }> }
) {
  const authResult = await requireWriteAuth();
  if (!authResult.authorized) return authResult.response;

  try {
    const { sonum } = await params;
    const soNum = decodeURIComponent(sonum).trim();
    if (!soNum || soNum.length > 30) {
      return NextResponse.json(
        { ok: false, error: "Invalid sonum." },
        { status: 400 }
      );
    }

    const body = await request.json();
    const action = body?.action === "cancel" ? "cancel" : "update";

    if (action === "cancel") {
      const res = await triggerExpressQuotationWrite({
        action: "cancel",
        sonum: soNum,
      });
      return NextResponse.json(res.data, { status: res.status });
    }

    const validation = validateQuotationPayload(body);
    if (!validation.ok) {
      return NextResponse.json(
        { ok: false, error: validation.error },
        { status: 400 }
      );
    }

    const res = await triggerExpressQuotationWrite({
      action: "update",
      sonum: soNum,
      ...validation.data,
    });
    return NextResponse.json(res.data, { status: res.status });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: String(err) },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ sonum: string }> }
) {
  const authResult = await requireWriteAuth();
  if (!authResult.authorized) return authResult.response;

  try {
    const { sonum } = await params;
    const soNum = decodeURIComponent(sonum).trim();
    if (!soNum || soNum.length > 30) {
      return NextResponse.json(
        { ok: false, error: "Invalid sonum." },
        { status: 400 }
      );
    }
    const res = await triggerExpressQuotationWrite({
      action: "delete",
      sonum: soNum,
    });
    return NextResponse.json(res.data, { status: res.status });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: String(err) },
      { status: 500 }
    );
  }
}

