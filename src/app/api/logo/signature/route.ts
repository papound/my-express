import { requireAuth } from "@/lib/auth-guard";
import { ALLOWED_SIGNATURE_ROLES } from "@/lib/validation";
import { NextResponse } from "next/server";
import {
  getAuthorizedSignatureBuffer,
  getSignaturesConfig,
} from "@/lib/logo";
import { getActiveDataPath } from "@/lib/dbf/company-context";

const TRANSPARENT_1PX_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAEASTN754=",
  "base64"
);

const ALLOWED_IMAGE_MIMES: Record<string, string> = {
  png: "image/png",
  jpeg: "image/jpeg",
  jpg: "image/jpeg",
  webp: "image/webp",
};

export async function GET(request: Request) {
  const authResult = await requireAuth();
  if (!authResult.authorized) return authResult.response;

  try {
    const { searchParams } = new URL(request.url);
    const rawRole = searchParams.get("role") || "authorized";
    const role = ALLOWED_SIGNATURE_ROLES.has(rawRole) ? rawRole : "authorized";

    const config = getSignaturesConfig();
    const roleCfg = config[role];

    if (roleCfg) {
      if (roleCfg.type === "blank") {
        return new NextResponse(new Uint8Array(TRANSPARENT_1PX_PNG), {
          headers: {
            "Content-Type": "image/png",
            "Cache-Control": "no-cache",
          },
        });
      }

      if (roleCfg.type === "custom" && roleCfg.dataUrl) {
        // Parse data URL: restrict to png/jpeg/webp
        const match = roleCfg.dataUrl.match(
          /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=]+)$/
        );
        if (match) {
          const mimeType = ALLOWED_IMAGE_MIMES[match[1].toLowerCase()];
          const buffer = Buffer.from(match[2], "base64");
          return new NextResponse(new Uint8Array(buffer), {
            headers: {
              "Content-Type": mimeType,
              "Cache-Control": "no-cache",
            },
          });
        }
      }
    }

    // Default fallback
    if (
      role === "authorized" ||
      role === "billing" ||
      (roleCfg && roleCfg.type === "default")
    ) {
      const dataPath = await getActiveDataPath();
      const buffer = getAuthorizedSignatureBuffer(dataPath);
      if (!buffer) {
        return new NextResponse(new Uint8Array(TRANSPARENT_1PX_PNG), {
          headers: { "Content-Type": "image/png" },
        });
      }

      const isPng = buffer.length > 8 && buffer[0] === 0x89 && buffer[1] === 0x50;
      const contentType = isPng ? "image/png" : "image/bmp";

      return new NextResponse(new Uint8Array(buffer), {
        headers: {
          "Content-Type": contentType,
          "Cache-Control": "no-cache",
        },
      });
    }

    // For other roles without custom signature and not defaulting to company signature
    return new NextResponse(new Uint8Array(TRANSPARENT_1PX_PNG), {
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "no-cache",
      },
    });
  } catch {
    return new NextResponse(new Uint8Array(TRANSPARENT_1PX_PNG), {
      headers: { "Content-Type": "image/png" },
    });
  }
}

