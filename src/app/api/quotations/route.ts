import {
  readAll,
  cleanStr,
  cleanNum,
  cleanDate,
  cleanSearchQuery,
  matchSearch,
} from "@/lib/dbf/reader";
import { triggerExpressQuotationWrite } from "@/lib/jenkins/express-write";
import { requireAuth, requireWriteAuth } from "@/lib/auth-guard";
import { validateQuotationPayload } from "@/lib/validation";
import { NextResponse } from "next/server";

export async function GET(request: Request) {
  const authResult = await requireAuth();
  if (!authResult.authorized) return authResult.response;

  try {
    const { searchParams } = new URL(request.url);
    const search = cleanSearchQuery(searchParams.get("search"));
    const dateFrom = searchParams.get("from");
    const dateTo = searchParams.get("to");
    const status = searchParams.get("status") ?? "all";
    const cuscod = searchParams.get("cuscod")?.trim() ?? "";
    const page = Math.max(1, parseInt(searchParams.get("page") ?? "1"));
    const limit = Math.min(200, parseInt(searchParams.get("limit") ?? "20"));

    const [rawSo, rawMas, rawArtrn] = await Promise.all([
      readAll<Record<string, unknown>>("OESO"),
      readAll<Record<string, unknown>>("ARMAS"),
      readAll<Record<string, unknown>>("ARTRN"),
    ]);

    // Build map of SONUM -> Linked Invoices
    const soInvoicesMap = new Map<
      string,
      Array<{
        DOCNUM: string;
        DOCDAT: Date | null;
        RECTYP: string;
        NETAMT: number;
        DOCSTAT: string;
      }>
    >();

    for (const r of rawArtrn) {
      const sonum = cleanStr(r.SONUM);
      if (!sonum) continue;
      if (!soInvoicesMap.has(sonum)) {
        soInvoicesMap.set(sonum, []);
      }
      soInvoicesMap.get(sonum)!.push({
        DOCNUM: cleanStr(r.DOCNUM),
        DOCDAT: cleanDate(r.DOCDAT),
        RECTYP: cleanStr(r.RECTYP),
        NETAMT: cleanNum(r.NETAMT),
        DOCSTAT: cleanStr(r.DOCSTAT),
      });
    }

    const cusMap = new Map(
      rawMas.map((r) => [
        cleanStr(r.CUSCOD),
        { CUSNAM: cleanStr(r.CUSNAM), TELNUM: cleanStr(r.TELNUM) },
      ])
    );

    let records = rawSo.map((r) => {
      const cuscod = cleanStr(r.CUSCOD);
      const sonum = cleanStr(r.SONUM);
      const linkedInvoices = soInvoicesMap.get(sonum) || [];
      return {
        SORECTYP: cleanStr(r.SORECTYP),
        SONUM: sonum,
        SODAT: cleanDate(r.SODAT),
        CUSCOD: cuscod,
        DEPCOD: cleanStr(r.DEPCOD),
        SLMCOD: cleanStr(r.SLMCOD),
        YOUREF: cleanStr(r.YOUREF),
        DLVDAT: cleanDate(r.DLVDAT),
        AMOUNT: cleanNum(r.AMOUNT),
        DISCAMT: cleanNum(r.DISCAMT),
        VATAMT: cleanNum(r.VATAMT),
        NETAMT: cleanNum(r.NETAMT),
        TOTAL: cleanNum(r.TOTAL),
        VATRAT: cleanNum(r.VATRAT),
        DOCSTAT: cleanStr(r.DOCSTAT),
        USERID: cleanStr(r.USERID),
        PRNCNT: cleanNum(r.PRNCNT),
        customer: cusMap.get(cuscod),
        invoices: linkedInvoices,
      };
    });

    if (status !== "all") records = records.filter((r) => r.DOCSTAT === status);
    if (cuscod) records = records.filter((r) => r.CUSCOD === cuscod);
    if (dateFrom) {
      const from = new Date(dateFrom);
      records = records.filter((r) => r.SODAT && r.SODAT >= from);
    }
    if (dateTo) {
      const to = new Date(dateTo);
      to.setHours(23, 59, 59);
      records = records.filter((r) => r.SODAT && r.SODAT <= to);
    }
    if (search) {
      records = records.filter(
        (r) =>
          matchSearch(r.SONUM, search) ||
          matchSearch(r.CUSCOD, search) ||
          matchSearch(r.customer?.CUSNAM, search) ||
          matchSearch(r.YOUREF, search) ||
          r.invoices.some((inv) => matchSearch(inv.DOCNUM, search))
      );
    }

    records.sort(
      (a, b) => (b.SODAT?.getTime() ?? 0) - (a.SODAT?.getTime() ?? 0)
    );

    const total = records.length;
    return NextResponse.json({
      data: records.slice((page - 1) * limit, page * limit),
      total,
      page,
      limit,
    });
  } catch (err) {
    return NextResponse.json(
      { error: "ไม่สามารถโหลดใบเสนอราคา", detail: String(err) },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const authResult = await requireWriteAuth();
  if (!authResult.authorized) return authResult.response;

  try {
    const body = await request.json();
    const validation = validateQuotationPayload(body);
    if (!validation.ok) {
      return NextResponse.json(
        { ok: false, error: validation.error },
        { status: 400 }
      );
    }

    const res = await triggerExpressQuotationWrite({
      action: "create",
      ...validation.data,
    });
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

