import { readAll, cleanStr, cleanNum, cleanDate } from "@/lib/dbf/reader";
import { requireAuth, requireWriteAuth } from "@/lib/auth-guard";
import { triggerExpressBillingWrite } from "@/lib/jenkins/express-write";
import { validateBillingPayload } from "@/lib/validation";
import { NextResponse } from "next/server";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ bilnum: string }> }
) {
  const authResult = await requireAuth();
  if (!authResult.authorized) return authResult.response;

  try {
    const { bilnum } = await params;
    const bilNum = decodeURIComponent(bilnum).trim();

    const [rawBil, rawMas, rawTrn, rawRm, rawInfo] = await Promise.all([
      readAll<Record<string, unknown>>("ARBIL"),
      readAll<Record<string, unknown>>("ARMAS"),
      readAll<Record<string, unknown>>("ARTRN"),
      readAll<Record<string, unknown>>("ARTRNRM"),
      readAll<Record<string, unknown>>("ISINFO"),
    ]);

    const header = rawBil.find((r) => cleanStr(r.BILNUM) === bilNum);
    if (!header) {
      return NextResponse.json(
        { error: `ไม่พบใบวางบิลเลขที่ ${bilNum}` },
        { status: 404 }
      );
    }

    const cuscod = cleanStr(header.CUSCOD);
    const customer = rawMas.find((r) => cleanStr(r.CUSCOD) === cuscod);

    // In Express, invoices belonging to a bill have ARTRN.BILNUM === bilNum
    const invoices = rawTrn
      .filter((trn) => cleanStr(trn.BILNUM) === bilNum)
      .map((inv) => ({
        DOCNUM: cleanStr(inv.DOCNUM),
        DOCDAT: cleanDate(inv.DOCDAT),
        DUEDAT: cleanDate(inv.DUEDAT),
        RECTYP: cleanStr(inv.RECTYP),
        AMOUNT: cleanNum(inv.AMOUNT),
        VATAMT: cleanNum(inv.VATAMT),
        NETAMT: cleanNum(inv.NETAMT),
        RCVAMT: cleanNum(inv.RCVAMT),
        REMAMT: cleanNum(inv.REMAMT),
      }))
      .sort((a, b) => (a.DOCDAT?.getTime() ?? 0) - (b.DOCDAT?.getTime() ?? 0));

    // Remarks from ARTRNRM (where DOCNUM === bilNum)
    const remarks = rawRm
      .filter((r) => cleanStr(r.DOCNUM) === bilNum)
      .map((r) => ({
        SEQNUM: cleanStr(r.SEQNUM),
        REMARK: cleanStr(r.REMARK),
      }))
      .sort((a, b) => a.SEQNUM.localeCompare(b.SEQNUM));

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

    const billing = {
      BILNUM: cleanStr(header.BILNUM),
      BILDAT: cleanDate(header.BILDAT),
      CUSCOD: cuscod,
      BILOUT: cleanDate(header.BILOUT),
      APPDAT: cleanDate(header.APPDAT),
      PAYCOND: cleanStr(header.PAYCOND),
      REMARK: cleanStr(header.REMARK),
      NETAMT: cleanNum(header.NETAMT),
      DOCSTAT: cleanStr(header.DOCSTAT),
      USERID: cleanStr(header.USERID),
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

    return NextResponse.json({
      billing,
      customer: customerData,
      invoices,
      remarks,
      company,
    });
  } catch (err) {
    console.error("GET /api/billing/[bilnum] error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดรายละเอียดใบวางบิลได้", detail: String(err) },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ bilnum: string }> }
) {
  const authResult = await requireWriteAuth();
  if (!authResult.authorized) return authResult.response;

  try {
    const { bilnum } = await params;
    const bilNum = decodeURIComponent(bilnum).trim();
    if (!bilNum || bilNum.length > 30) {
      return NextResponse.json(
        { ok: false, error: "Invalid bilnum." },
        { status: 400 }
      );
    }

    const body = await request.json();
    const action = body?.action === "cancel" ? "cancel" : "update";
    const userid =
      authResult.user.name || authResult.user.email || authResult.user.id || undefined;

    if (action === "cancel") {
      const res = await triggerExpressBillingWrite(
        {
          action: "cancel",
          bilnum: bilNum,
        },
        userid
      );
      return NextResponse.json(res.data, { status: res.status });
    }

    const validation = validateBillingPayload(body);
    if (!validation.ok) {
      return NextResponse.json(
        { ok: false, error: validation.error },
        { status: 400 }
      );
    }

    const res = await triggerExpressBillingWrite(
      {
        action: "update",
        bilnum: bilNum,
        ...validation.data,
      },
      userid
    );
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
  { params }: { params: Promise<{ bilnum: string }> }
) {
  const authResult = await requireWriteAuth();
  if (!authResult.authorized) return authResult.response;

  try {
    const { bilnum } = await params;
    const bilNum = decodeURIComponent(bilnum).trim();
    if (!bilNum || bilNum.length > 30) {
      return NextResponse.json(
        { ok: false, error: "Invalid bilnum." },
        { status: 400 }
      );
    }

    const userid =
      authResult.user.name || authResult.user.email || authResult.user.id || undefined;
    const res = await triggerExpressBillingWrite(
      {
        action: "delete",
        bilnum: bilNum,
      },
      userid
    );
    return NextResponse.json(res.data, { status: res.status });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: String(err) },
      { status: 500 }
    );
  }
}
