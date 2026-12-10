import { requireWriteAuth } from "@/lib/auth-guard";
import { triggerExpressReceiptWrite } from "@/lib/jenkins/express-write";
import { validateReceiptPayload } from "@/lib/validation";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const authResult = await requireWriteAuth();
  if (!authResult.authorized) return authResult.response;

  try {
    const body = await request.json();
    const userid =
      authResult.user.name || authResult.user.email || authResult.user.id || undefined;

    if (body?.action === "cancel") {
      const rcpnum =
        typeof body.rcpnum === "string"
          ? body.rcpnum.trim()
          : typeof body.docnum === "string"
          ? body.docnum.trim()
          : "";
      if (!rcpnum || rcpnum.length > 30) {
        return NextResponse.json(
          { ok: false, error: "rcpnum is required and must be at most 30 characters." },
          { status: 400 }
        );
      }

      const res = await triggerExpressReceiptWrite(
        {
          action: "cancel",
          rcpnum,
        },
        userid
      );
      return NextResponse.json(res.data, { status: res.status });
    }

    const validation = validateReceiptPayload(body);
    if (!validation.ok) {
      return NextResponse.json(
        { ok: false, error: validation.error },
        { status: 400 }
      );
    }

    const res = await triggerExpressReceiptWrite(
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
