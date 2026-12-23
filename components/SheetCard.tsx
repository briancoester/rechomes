import Link from "next/link";
import { SHEET_BLURB, SHEET_CREATE, SHEET_NAME, type SheetKind } from "@/lib/calc/kinds";
import { usd } from "@/lib/calc/format";
import { keyOf, stamp, type SheetVersion } from "@/lib/calc/history";
import SheetHistory from "./SheetHistory";

export type SavedSheet = { id: string; name: string; updated_at: string; summary: any };

/** Saved sheets for a file, each with its time-stamped history, and a button to start a new one. Used on the client file page and the staff file page. */
export default function SheetCard({ fileId, kind, sheets, versions = [], who }: { fileId: string; kind: SheetKind; sheets: SavedSheet[]; versions?: SheetVersion[]; who: "client" | "staff" }) {
  const k = keyOf(kind);
  return (
    <div className="card" id="numbers" style={{ scrollMarginTop: 12 }}>
      <h2>{who === "client" ? "Your numbers" : SHEET_NAME[kind]}</h2>
      <p className="muted small" style={{ margin: "6px 0 0" }}>{SHEET_BLURB[kind]} Every save is logged with the date and time, so you can see how the numbers changed.</p>
      {sheets.length > 0 && (
        <ul className="plain" style={{ listStyle: "none", padding: 0, margin: "12px 0 0", display: "grid", gap: 10 }}>
          {sheets.map((s) => {
            const vs = versions.filter((v) => v.sheet_id === s.id);
            const first = vs.length ? vs.reduce((a, b) => (a.version_no < b.version_no ? a : b)) : null;
            return (
              <li key={s.id} className="sh-item">
                <Link href={`/sheet/${fileId}/${kind}?s=${s.id}`} className="sc-row">
                  <span>
                    <b>{s.name}</b>
                    {s.summary?.address && s.summary.address !== s.name && <small className="muted"> · {s.summary.address}</small>}
                    <small className="muted" style={{ display: "block" }}>Last saved {stamp(s.updated_at)}{first && vs.length > 1 ? ` · started ${stamp(first.saved_at)}` : ""}</small>
                  </span>
                  <span className="muted" style={{ textAlign: "right" }}>
                    {typeof s.summary?.price === "number" && s.summary.price > 0 && <span style={{ display: "block" }}>{kind === "buyer" ? "Price" : "Sale price"}: <b style={{ color: "var(--ink)" }}>{usd(s.summary.price, false)}</b></span>}
                    {typeof s.summary?.[k.field] === "number" && <span style={{ display: "block" }}>{k.label}: <b style={{ color: "var(--ink)" }}>{usd(s.summary[k.field], false)}</b></span>}
                  </span>
                </Link>
                {vs.length > 0 && (
                  <details className="sh-hist">
                    <summary>History · {vs.length} saved version{vs.length === 1 ? "" : "s"}</summary>
                    <SheetHistory fileId={fileId} kind={kind} versions={vs} />
                  </details>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <div className="actions" style={{ marginTop: 12 }}>
        <Link className="btn" href={`/sheet/${fileId}/${kind}?new=1`} style={{ width: "auto" }}>{sheets.length ? (kind === "buyer" ? "Add another property" : "Create another") : SHEET_CREATE[kind]}</Link>
      </div>
    </div>
  );
}
