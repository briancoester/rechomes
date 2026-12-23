import Link from "next/link";
import { usd } from "@/lib/calc/format";
import { keyOf, stamp, type SheetVersion } from "@/lib/calc/history";

/** The saved-version log for one sheet, newest first. Each row opens that version; saving from it adds a new version. */
export default function SheetHistory({ fileId, kind, versions, activeId }: { fileId: string; kind: "buyer" | "seller"; versions: SheetVersion[]; activeId?: string }) {
  const k = keyOf(kind);
  const list = [...versions].sort((a, b) => b.version_no - a.version_no);
  return (
    <ol className="plain sh-list">
      {list.map((v, idx) => {
        const prev = list[idx + 1];
        const cur = v.summary?.[k.field], was = prev?.summary?.[k.field];
        const diff = typeof cur === "number" && typeof was === "number" ? Math.round(cur - was) : null;
        const price = v.summary?.price;
        const pp = prev?.summary?.price;
        const priceDiff = typeof price === "number" && typeof pp === "number" ? Math.round(price - pp) : null;
        return (
          <li key={v.id} className={activeId === v.id ? "on" : ""}>
            <Link href={`/sheet/${fileId}/${kind}?s=${v.sheet_id}&v=${v.id}`}>
              <span className="sh-top"><b>Version {v.version_no}</b> <span className="muted">· {stamp(v.saved_at)}{v.saved_by_name ? ` · ${v.saved_by_name}` : ""}</span></span>
              <span className="sh-nums">
                {typeof price === "number" && price > 0 && <span>{kind === "buyer" ? "Price" : "Sale price"} <b>{usd(price, false)}</b>{priceDiff ? <em> ({priceDiff > 0 ? "+" : "–"}{usd(Math.abs(priceDiff), false)})</em> : null}</span>}
                {typeof cur === "number" && <span>{k.label} <b>{usd(cur, false)}</b>{diff ? <em> ({diff > 0 ? "+" : "–"}{usd(Math.abs(diff), false)})</em> : null}</span>}
                {kind === "buyer" && typeof v.summary?.monthly === "number" && <span>Monthly <b>{usd(v.summary.monthly, false)}</b></span>}
              </span>
              {v.note && <span className="sh-note">“{v.note}”</span>}
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
