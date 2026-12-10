import {
  readAll,
  cleanStr,
  cleanNum,
  cleanDate,
  findOne,
  cleanSearchQuery,
  matchSearch,
} from "@/lib/dbf/reader";
import { requireAuth, requireWriteAuth } from "@/lib/auth-guard";
import { triggerExpressInvoiceWrite } from "@/lib/jenkins/express-write";
import { validateInvoicePayload } from "@/lib/validation";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const authResult = await requireAuth();
  if (!authResult.authorized) return authResult.response;

  try {
    const { searchParams } = new URL(request.url);
    const rectyp = searchParams.get("rectyp") ?? "all";
    const cuscod = searchParams.get("cuscod")?.trim() ?? ""; // "1"=เงินสด, "2"=เครดิต, "all"
    const search = cleanSearchQuery(searchParams.get("search"));
    const dateFrom = searchParams.get("from"); // YYYY-MM-DD
    const dateTo = searchParams.get("to");
    const sortBy = searchParams.get("sortBy") === "docnum" ? "docnum" : "docdat";
    const sortOrder = searchParams.get("sortOrder") === "asc" ? "asc" : "desc";
    const page = Math.max(1, parseInt(searchParams.get("page") ?? "1"));
    const limit = Math.min(200, parseInt(searchParams.get("limit") ?? "20"));

    // Load ARTRN + ARMAS in parallel
    const [rawTrn, rawMas] = await Promise.all([
      readAll<Record<string, unknown>>("ARTRN"),
      readAll<Record<string, unknown>>("ARMAS"),
    ]);

    // Build customer lookup map
    const cusMap = new Map(
      rawMas.map((r) => [
        cleanStr(r.CUSCOD),
        {
          CUSNAM: cleanStr(r.CUSNAM),
          PRENAM: cleanStr(r.PRENAM),
          TAXID: cleanStr(r.TAXID),
          ADDR01: cleanStr(r.ADDR01),
        },
      ])
    );

    // Build deposit usage map: ADVNUM -> list of sales invoices that deducted this deposit
    const depositUsageMap = new Map<
      string,
      Array<{
        DOCNUM: string;
        RECTYP: string;
        ADVAMT: number;
        DOCDAT: Date | null;
      }>
    >();

    for (const r of rawTrn) {
      const advnum = cleanStr(r.ADVNUM);
      const advamt = cleanNum(r.ADVAMT);
      if (advnum && advnum.length > 2) {
        if (!depositUsageMap.has(advnum)) {
          depositUsageMap.set(advnum, []);
        }
        depositUsageMap.get(advnum)!.push({
          DOCNUM: cleanStr(r.DOCNUM),
          RECTYP: cleanStr(r.RECTYP),
          ADVAMT: advamt,
          DOCDAT: cleanDate(r.DOCDAT),
        });
      }
    }

    let records = rawTrn.map((r) => {
      const cuscod = cleanStr(r.CUSCOD);
      const docnum = cleanStr(r.DOCNUM);
      const advnum = cleanStr(r.ADVNUM);
      const advamt = cleanNum(r.ADVAMT);
      const validAdvnum = advnum && advnum.length > 2 ? advnum : null;
      const rawBilnum = cleanStr(r.BILNUM);
      const validBilnum =
        rawBilnum && rawBilnum !== "~" && rawBilnum.length > 2 ? rawBilnum : null;
      const appliedInvoices = depositUsageMap.get(docnum) ?? [];

      return {
        RECTYP: cleanStr(r.RECTYP),
        DOCNUM: docnum,
        DOCDAT: cleanDate(r.DOCDAT),
        CUSCOD: cuscod,
        SONUM: cleanStr(r.SONUM),
        DEPCOD: cleanStr(r.DEPCOD),
        FLGVAT: cleanStr(r.FLGVAT),
        SLMCOD: cleanStr(r.SLMCOD),
        YOUREF: cleanStr(r.YOUREF),
        DUEDAT: cleanDate(r.DUEDAT),
        BILNUM: validBilnum,
        AMOUNT: cleanNum(r.AMOUNT),
        DISCAMT: cleanNum(r.DISCAMT),
        AFTDISC: cleanNum(r.AFTDISC),
        ADVNUM: validAdvnum,
        ADVAMT: advamt,
        VATAMT: cleanNum(r.VATAMT),
        NETAMT: cleanNum(r.NETAMT),
        TOTAL: cleanNum(r.TOTAL),
        RCVAMT: cleanNum(r.RCVAMT),
        REMAMT: cleanNum(r.REMAMT),
        VATRAT: cleanNum(r.VATRAT),
        DOCSTAT: cleanStr(r.DOCSTAT),
        USERID: cleanStr(r.USERID),
        PRNDAT: cleanDate(r.PRNDAT),
        PRNCNT: cleanNum(r.PRNCNT),
        BILLTO: cleanStr(r.BILLTO),
        ORGNUM: cleanNum(r.ORGNUM),
        appliedInvoices,
        // joined
        customer: cusMap.get(cuscod),
      };
    });

    // Filter by rectyp
    if (rectyp !== "all") {
      if (rectyp === "3" || rectyp === "2") {
        records = records.filter((r) => r.RECTYP === "3" || r.RECTYP === "2");
      } else {
        records = records.filter((r) => r.RECTYP === rectyp);
      }
    }

    if (cuscod) {
      records = records.filter((r) => r.CUSCOD === cuscod);
    }

    // Filter by date range
    if (dateFrom) {
      const from = new Date(dateFrom);
      records = records.filter((r) => r.DOCDAT && r.DOCDAT >= from);
    }
    if (dateTo) {
      const to = new Date(dateTo);
      to.setHours(23, 59, 59);
      records = records.filter((r) => r.DOCDAT && r.DOCDAT <= to);
    }

    // Filter by search (customer name / doc number / po number / so number)
    if (search) {
      records = records.filter(
        (r) =>
          matchSearch(r.DOCNUM, search) ||
          matchSearch(r.CUSCOD, search) ||
          matchSearch(r.customer?.CUSNAM, search) ||
          matchSearch(
            r.customer ? `${r.customer.PRENAM}${r.customer.CUSNAM}` : "",
            search
          ) ||
          matchSearch(r.YOUREF, search) ||
          matchSearch(r.SONUM, search) ||
          matchSearch(r.ADVNUM, search) ||
          r.appliedInvoices.some((a) => matchSearch(a.DOCNUM, search))
      );
    }

    // Sort by requested column and direction
    const dir = sortOrder === "asc" ? 1 : -1;
    records.sort((a, b) => {
      if (sortBy === "docnum") {
        return a.DOCNUM.localeCompare(b.DOCNUM) * dir;
      }
      const dateDiff = (a.DOCDAT?.getTime() ?? 0) - (b.DOCDAT?.getTime() ?? 0);
      if (dateDiff !== 0) return dateDiff * dir;
      return a.DOCNUM.localeCompare(b.DOCNUM) * dir;
    });

    const total = records.length;
    const paginated = records.slice((page - 1) * limit, page * limit);

    return NextResponse.json({ data: paginated, total, page, limit });
  } catch (err) {
    console.error("GET /api/invoices error:", err);
    return NextResponse.json(
      { error: "ไม่สามารถโหลดข้อมูลใบขายได้", detail: String(err) },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const authResult = await requireWriteAuth();
  if (!authResult.authorized) return authResult.response;

  try {
    const body = await request.json();
    const validation = validateInvoicePayload(body);
    if (!validation.ok) {
      return NextResponse.json(
        { ok: false, error: validation.error },
        { status: 400 }
      );
    }

    const userid =
      authResult.user.name || authResult.user.email || authResult.user.id || undefined;
    const res = await triggerExpressInvoiceWrite(
      {
        action: "create",
        ...validation.data,
      },
      userid
    );
    return NextResponse.json(res.data, {
      status: res.ok ? 201 : res.status,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: String(err) },
      { status: 500 }
    );
  }
}

