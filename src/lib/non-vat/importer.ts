import fs from "fs";
import path from "path";
import { DBFFile } from "dbffile";
import { getDbfRootPath } from "@/lib/dbf/company-context";
import { upsertProduct } from "./db";

export interface ImportProductsResult {
  companyPath: string;
  headOfficeLocCod: string;
  headOfficeName: string;
  matchedInStloc: number;
  importedCount: number;
}

function findDbfCaseInsensitive(dirPath: string, targetName: string): string | null {
  if (!fs.existsSync(dirPath)) return null;
  const targetLower = targetName.toLowerCase();
  const entries = fs.readdirSync(dirPath);
  const found = entries.find((entry) => entry.toLowerCase() === targetLower);
  return found ? path.join(dirPath, found) : null;
}

function cleanStr(val: unknown): string {
  return String(val ?? "")
    .replace(/\u00a0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function resolveExpressSourceDir(preferredCompanyId?: string): string {
  const root = getDbfRootPath("realtime");
  if (preferredCompanyId) {
    const candidate = path.join(root, preferredCompanyId);
    if (fs.existsSync(candidate)) return candidate;
  }

  const writeTesPath = path.join(root, "WriteTes");
  if (fs.existsSync(writeTesPath)) return writeTesPath;

  const envPath = process.env.DBF_DATA_PATH?.trim();
  if (envPath && fs.existsSync(path.resolve(envPath))) {
    return path.resolve(envPath);
  }

  const thongThaPath = path.join(root, "ThongTha");
  if (fs.existsSync(thongThaPath)) return thongThaPath;

  throw new Error(`Express DBF directory not found under ${root}`);
}

export async function importHeadOfficeProductsFromDbf(
  preferredCompanyId?: string
): Promise<ImportProductsResult> {
  const companyPath = resolveExpressSourceDir(preferredCompanyId);
  const stlocPath = findDbfCaseInsensitive(companyPath, "STLOC.DBF");
  const stmasPath = findDbfCaseInsensitive(companyPath, "STMAS.DBF");
  const istabPath = findDbfCaseInsensitive(companyPath, "ISTAB.DBF");

  if (!stlocPath || !stmasPath) {
    throw new Error(`Missing STLOC.DBF or STMAS.DBF in ${companyPath}`);
  }

  // 1. Resolve Head Office LOCCOD & Unit (QUCOD) map from ISTAB.DBF (Read-Only, CP874 -> UTF-8)
  let headOfficeLocCod = "01";
  let headOfficeName = "คลังสำนักงานใหญ่";
  const unitMap = new Map<string, string>();

  if (istabPath) {
    const istab = await DBFFile.open(istabPath, { encoding: "cp874", readMode: "loose" });
    const total = istab.recordCount;
    for (let offset = 0; offset < total; offset += 1000) {
      const batch = await istab.readRecords(1000);
      if (batch.length === 0) break;
      for (const rec of batch) {
        const tabtyp = cleanStr(rec.TABTYP);
        const typcod = cleanStr(rec.TYPCOD);
        const typdes = cleanStr(rec.TYPDES);
        const typdes2 = cleanStr(rec.TYPDES2);
        const shortnam = cleanStr(rec.SHORTNAM);

        if (tabtyp === "21" && (typdes.includes("สำนักงานใหญ่") || typdes2.toLowerCase().includes("head office"))) {
          headOfficeLocCod = typcod || "01";
          headOfficeName = typdes || headOfficeName;
        } else if (tabtyp === "20" && typcod) {
          unitMap.set(typcod, typdes || shortnam || typcod);
        }
      }
    }
  }

  // 2. Read STLOC.DBF (Read-Only) and collect STKCOD in Head Office warehouse (ignore stock balance)
  const headOfficeCodes = new Set<string>();
  const stloc = await DBFFile.open(stlocPath, { encoding: "cp874", readMode: "loose" });
  while (true) {
    const batch = await stloc.readRecords(1000);
    if (batch.length === 0) break;
    for (const rec of batch) {
      const loccod = cleanStr(rec.LOCCOD);
      const stkcod = cleanStr(rec.STKCOD);
      if (stkcod && loccod === headOfficeLocCod) {
        headOfficeCodes.add(stkcod);
      }
    }
  }

  // 3. Read STMAS.DBF (Read-Only) for matching STKCOD (no stock quantity imported)
  let importedCount = 0;
  const stmas = await DBFFile.open(stmasPath, { encoding: "cp874", readMode: "loose" });
  while (true) {
    const batch = await stmas.readRecords(1000);
    if (batch.length === 0) break;
    for (const rec of batch) {
      const stkcod = cleanStr(rec.STKCOD);
      if (!stkcod || !headOfficeCodes.has(stkcod)) continue;

      const description = cleanStr(rec.STKDES) || stkcod;
      const unitPrice = Number(rec.SELLPR1 ?? rec.UNITPR ?? 0) || 0;
      const qucod = cleanStr(rec.QUCOD);
      const unit = unitMap.get(qucod) || qucod || "ชิ้น";

      await upsertProduct({
        stk_code: stkcod,
        description,
        unit_price: unitPrice,
        unit,
        source: "express_import",
      });
      importedCount += 1;
    }
  }

  return {
    companyPath,
    headOfficeLocCod,
    headOfficeName,
    matchedInStloc: headOfficeCodes.size,
    importedCount,
  };
}
