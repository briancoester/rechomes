import Link from "next/link";
import { SHEET_BLURB, SHEET_CREATE, SHEET_NAME, type SheetKind } from "@/lib/calc/kinds";
import { usd } from "@/lib/calc/format";

export type SavedSheet = { id: string; name: string; updated_at: string; summary: any };

/** Saved sheets for a file, with a button to start a new one. Used on the client file page and the staff file page. */
export default function SheetCard({ fileId, kind, sheets, who }: { fileId: string; kind: SheetKind; sheets: SavedSheet[]; who: "client" | "staff" }) {
  const key = kind === "buyer" ? ["Cash at settlement", "cash"] : ["Estimated net", "net"];
  return (
    <div className="card" id="numbers" style={{ scrollMarginTop: 12 }}>
      <h2>{who === "client" ? "Your numbers" : SHEET_NAME[kind]}</h2>
      <p className="muted small" style={{ margin: "6px 0 0" }}>{SHEET_BLURB[kind]}</p>
      {sheets.length > 0 && (
        <ul className="plain" style={{ listStyle: "none", padding: 0, margin: "12px 0 0", display: "grid", gap: 8 }}>
          {sheets.map((s) => (
            <li key={s.id}>
              <Link href={`/sheet/${fileId}/${kind}?s=${s.id}`} className="sc-row">
                <span><b>{s.name}</b><small className="muted"> · saved {new Date(s.updated_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/New_York" })}</small></span>
                {typeof s.summary?.[key[1]] === "number" && <span className="muted">{key[0]}: <b style={{ color: "var(--ink)" }}>{usd(s.summary[key[1]], false)}</b></span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="actions" style={{ marginTop: 12 }}>
        <Link className="btn" href={`/sheet/${fileId}/${kind}?new=1`} style={{ width: "auto" }}>{sheets.length ? "Create another" : SHEET_CREATE[kind]}</Link>
      </div>
    </div>
  );
}
