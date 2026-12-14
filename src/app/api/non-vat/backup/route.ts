import { NextRequest, NextResponse } from "next/server";
import { requireWriteAuth } from "@/lib/auth-guard";
import { getActiveCompanyId } from "@/lib/dbf/company-context";

export async function POST(req: NextRequest) {
  const authResult = await requireWriteAuth();
  if (!authResult.authorized) return authResult.response;

  let mode: "full" | "non_vat_only" = "full";
  try {
    const body = (await req.json()) as { mode?: string };
    if (body?.mode === "non_vat_only") {
      mode = "non_vat_only";
    }
  } catch {
    // Default to full if no JSON body is provided
  }

  const activeCompany = await getActiveCompanyId();
  const jenkinsUrl = (process.env.JENKINS_URL || "").replace(/\/+$/, "");
  const jenkinsUser = process.env.JENKINS_USER || "";
  const jenkinsToken = process.env.JENKINS_API_TOKEN || "";
  const jobName = (process.env.JENKINS_BACKUP_JOB || "backup-my-express").trim();

  if (!jenkinsUrl || !jenkinsUser || !jenkinsToken) {
    return NextResponse.json(
      {
        ok: false,
        error: "Missing Jenkins configuration (JENKINS_URL, JENKINS_USER, JENKINS_API_TOKEN).",
      },
      { status: 500 }
    );
  }

  const authHeader =
    "Basic " + Buffer.from(`${jenkinsUser}:${jenkinsToken}`).toString("base64");
  const headers: Record<string, string> = { Authorization: authHeader };

  try {
    const crumbRes = await fetch(`${jenkinsUrl}/crumbIssuer/api/json`, { headers });
    if (crumbRes.ok) {
      const crumbData = (await crumbRes.json()) as {
        crumbRequestField?: string;
        crumb?: string;
      };
      if (crumbData.crumbRequestField && crumbData.crumb) {
        headers[crumbData.crumbRequestField] = crumbData.crumb;
      }
    }
  } catch {
    // Crumb issuer may be disabled
  }

  const encodedJob = encodeURIComponent(jobName);
  const form = new URLSearchParams({
    BACKUP_SCOPE: mode,
    COMPANY: mode === "non_vat_only" ? activeCompany : "",
  });

  let triggerRes = await fetch(`${jenkinsUrl}/job/${encodedJob}/buildWithParameters`, {
    method: "POST",
    headers: {
      ...headers,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: form.toString(),
  });

  if (triggerRes.status === 400) {
    triggerRes = await fetch(`${jenkinsUrl}/job/${encodedJob}/build`, {
      method: "POST",
      headers,
    });
  }

  if (!triggerRes.ok && triggerRes.status !== 201) {
    const errText = await triggerRes.text();
    return NextResponse.json(
      {
        ok: false,
        error: `Jenkins trigger failed (${triggerRes.status}): ${errText.slice(0, 300)}`,
      },
      { status: 502 }
    );
  }

  const queueLocation = triggerRes.headers.get("location");
  let buildNumber: number | null = null;
  let buildUrl: string | null = null;

  if (queueLocation) {
    const queueApi = `${queueLocation.replace(/\/+$/, "")}/api/json`;
    for (let i = 0; i < 6; i++) {
      await new Promise((r) => setTimeout(r, 1000));
      try {
        const qRes = await fetch(queueApi, { headers: { Authorization: authHeader } });
        if (!qRes.ok) continue;
        const qData = (await qRes.json()) as {
          cancelled?: boolean;
          executable?: { number?: number; url?: string };
        };
        if (qData.cancelled) {
          return NextResponse.json(
            { ok: false, error: `งาน ${jobName} ถูกยกเลิกในคิว Jenkins` },
            { status: 502 }
          );
        }
        if (qData.executable?.number) {
          buildNumber = qData.executable.number;
          buildUrl = qData.executable.url || null;
          break;
        }
      } catch {
        // Ignore transient queue poll errors
      }
    }
  }

  const scopeLabel =
    mode === "non_vat_only"
      ? `Sync & Backup เฉพาะ Non-VAT (${activeCompany})`
      : "Full Backup (Express ทุกบริษัท + Non-VAT)";

  return NextResponse.json({
    ok: true,
    mode,
    company: activeCompany,
    job: jobName,
    buildNumber,
    buildUrl,
    message: buildNumber
      ? `เริ่มงาน ${scopeLabel} (${jobName} #${buildNumber}) บน Jenkins แล้ว`
      : `ส่งคำสั่ง ${scopeLabel} (${jobName}) เข้าคิว Jenkins แล้ว`,
  });
}
