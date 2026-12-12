export const ALLOWED_WRITE_COMPANIES = ["WriteTes", "ThongTha"] as const;

export type AllowedWriteCompany = (typeof ALLOWED_WRITE_COMPANIES)[number];

/**
 * Returns true when the given Express company ID is permitted to perform write operations.
 */
export function isWriteAllowedCompany(companyId?: string | null): boolean {
  if (!companyId) return false;
  return (ALLOWED_WRITE_COMPANIES as readonly string[]).includes(companyId);
}
