import { requireAuth, requireWriteAuth } from "@/lib/auth-guard";
import {
  ALLOWED_SIGNATURE_ROLES,
  ALLOWED_SIGNATURE_TYPES,
  isValidPngDataUrl,
} from "@/lib/validation";
import { NextResponse } from "next/server";
import {
  getSignaturesConfig,
  saveSignaturesConfig,
  getAuthorizedSignatureBase64,
  type SignaturesMap,
  type SignatureRoleConfig,
} from "@/lib/logo";
import { getActiveDataPath } from "@/lib/dbf/company-context";

export async function GET() {
  const authResult = await requireAuth();
  if (!authResult.authorized) return authResult.response;

  try {
    const dataPath = await getActiveDataPath();
    const fullConfig = getSignaturesConfig() as Record<string, any>;
    const defaultBase64 = getAuthorizedSignatureBase64(dataPath);
    const library = Array.isArray(fullConfig.__library) ? fullConfig.__library : [];
    const config = { ...fullConfig };
    delete config.__library;

    return NextResponse.json({
      config,
      defaultBase64,
      library,
    });
  } catch (err) {
    return NextResponse.json(
      { error: "Failed to read signatures", detail: String(err) },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const authResult = await requireWriteAuth();
  if (!authResult.authorized) return authResult.response;

  try {
    const body = await request.json();

    // Supports updating a single role or multiple roles
    const currentConfig = getSignaturesConfig() as Record<string, any>;

    if (body.config && typeof body.config === "object" && !Array.isArray(body.config)) {
      for (const [cfgRole, cfgVal] of Object.entries(body.config)) {
        if (!ALLOWED_SIGNATURE_ROLES.has(cfgRole)) {
          return NextResponse.json(
            { error: `Invalid signature role: ${cfgRole}` },
            { status: 400 }
          );
        }
        if (!cfgVal || typeof cfgVal !== "object") {
          return NextResponse.json(
            { error: `Invalid config entry for role: ${cfgRole}` },
            { status: 400 }
          );
        }
        const entry = cfgVal as Record<string, unknown>;
        if (
          typeof entry.type !== "string" ||
          !ALLOWED_SIGNATURE_TYPES.has(entry.type)
        ) {
          return NextResponse.json(
            { error: `Invalid signature type for role: ${cfgRole}` },
            { status: 400 }
          );
        }
        if (entry.dataUrl !== undefined && entry.dataUrl !== null && !isValidPngDataUrl(entry.dataUrl)) {
          return NextResponse.json(
            { error: `Invalid PNG dataUrl or exceeds 700KB for role: ${cfgRole}` },
            { status: 400 }
          );
        }
      }

      if (body.library !== undefined) {
        if (!Array.isArray(body.library) || body.library.length > 50) {
          return NextResponse.json(
            { error: "Invalid signature library format or size" },
            { status: 400 }
          );
        }
        for (const item of body.library) {
          if (
            !item ||
            typeof item !== "object" ||
            !isValidPngDataUrl((item as Record<string, unknown>).dataUrl)
          ) {
            return NextResponse.json(
              { error: "Library items must contain a valid PNG dataUrl (max 700KB)" },
              { status: 400 }
            );
          }
        }
      }

      const mergedLibrary = Array.isArray(body.library)
        ? body.library
        : Array.isArray(currentConfig.__library)
        ? currentConfig.__library
        : [];

      const newConfig = {
        ...currentConfig,
        ...body.config,
        __library: mergedLibrary,
      };
      saveSignaturesConfig(newConfig);

      const returnedConfig = { ...newConfig };
      delete returnedConfig.__library;
      return NextResponse.json({
        success: true,
        config: returnedConfig,
        library: mergedLibrary,
      });
    }

    const { role, type, dataUrl } = body as {
      role: string;
      type: "default" | "custom" | "blank";
      dataUrl?: string | null;
    };

    if (!role || typeof role !== "string" || !ALLOWED_SIGNATURE_ROLES.has(role)) {
      return NextResponse.json(
        { error: "Invalid or missing signature role" },
        { status: 400 }
      );
    }

    const sigType = type || "default";
    if (!ALLOWED_SIGNATURE_TYPES.has(sigType)) {
      return NextResponse.json(
        { error: "Invalid signature type" },
        { status: 400 }
      );
    }

    if (dataUrl !== undefined && dataUrl !== null && !isValidPngDataUrl(dataUrl)) {
      return NextResponse.json(
        { error: "dataUrl must be a valid PNG data URL (max 700KB)" },
        { status: 400 }
      );
    }

    const prevRoleDataUrl = currentConfig[role]?.dataUrl || null;
    const roleConfig: SignatureRoleConfig = {
      type: sigType,
      dataUrl: sigType === "custom" ? (dataUrl || prevRoleDataUrl) : prevRoleDataUrl,
      updatedAt: new Date().toISOString(),
    };

    const updatedConfig: SignaturesMap = {
      ...currentConfig,
      [role]: roleConfig,
    };

    saveSignaturesConfig(updatedConfig);

    const returnedConfig = { ...updatedConfig };
    delete (returnedConfig as any).__library;
    return NextResponse.json({
      success: true,
      role,
      config: returnedConfig,
      roleConfig,
      library: (currentConfig.__library as any[]) || [],
    });
  } catch (err) {
    return NextResponse.json(
      { error: "Failed to save signature", detail: String(err) },
      { status: 500 }
    );
  }
}

