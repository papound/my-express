import { auth } from "@/auth";
import { NextResponse } from "next/server";

export interface AuthSessionUser {
  id?: string;
  name?: string | null;
  email?: string | null;
  role?: string;
}

export type AuthGuardResult =
  | { authorized: true; user: AuthSessionUser }
  | { authorized: false; response: NextResponse };

export async function requireAuth(
  allowedRoles?: string[]
): Promise<AuthGuardResult> {
  const session = await auth();

  if (!session?.user) {
    return {
      authorized: false,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  const user = session.user as AuthSessionUser;

  if (allowedRoles && allowedRoles.length > 0) {
    const role = typeof user.role === "string" ? user.role.trim().toLowerCase() : "";
    const normalized = allowedRoles.map((r) => r.trim().toLowerCase());
    if (!role || !normalized.includes(role)) {
      return {
        authorized: false,
        response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
      };
    }
  }

  return { authorized: true, user };
}

/**
 * Guard for state-changing write endpoints.
 * Requires an authenticated user, and if `role` is set on the user,
 * it must be "admin" or "staff" (blocking "viewer" or other read-only roles with 403).
 */
export async function requireWriteAuth(): Promise<AuthGuardResult> {
  const result = await requireAuth();
  if (!result.authorized) return result;

  const role =
    typeof result.user.role === "string"
      ? result.user.role.trim().toLowerCase()
      : "";

  if (role && role !== "admin" && role !== "staff") {
    return {
      authorized: false,
      response: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    };
  }

  return result;
}
