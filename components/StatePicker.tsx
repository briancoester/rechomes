"use client";
import { useEffect, useState } from "react";
import { STATES } from "@/lib/framework";

type US = { viewBox: string; states: { id: string; n: string; d: string; cx: number; cy: number; area: number }[] };
let cache: US | null | undefined;

/** Pick any number of states by tapping a map of the country, or from a list. */
export default function StatePicker({ id, label, hint, value, onToggle }: {
  id: string; label: string; hint?: string; value: string[]; onToggle: (abbr: string) => void;
}) {
  const [us, setUs] = useState<US | null | undefined>(cache);
  const [mode, setMode] = useState<"map" | "list">("map");
  const [hover, setHover] = useState("");
  useEffect(() => {
    if (cache !== undefined) { setUs(cache); return; }
    let live = true;
    fetch("/geo/US.json").then((r) => (r.ok ? r.json() : null)).catch(() => null).then((j) => { cache = j; if (live) setUs(j); });
    return () => { live = false; };
  }, []);
  const on = new Set(value);
  const showMap = mode === "map" && us;
  const name = (a: string) => us?.states.find((s) => s.id === a)?.n ?? a;

  return (
    <div className="f" role="group" aria-labelledby={id + "_l"}>
      <span id={id + "_l"} style={{ fontWeight: 500 }}>{label}</span>
      {hint && <span className="hint">{hint}</span>}
      <div className="seg" style={{ marginTop: 10 }} role="group" aria-label="How to pick">
        <button type="button" aria-pressed={mode === "map"} onClick={() => setMode("map")}>Pick on the map</button>
        <button type="button" aria-pressed={mode === "list"} onClick={() => setMode("list")}>Pick from a list</button>
      </div>
      {value.length > 0 && (
        <div className="chips" aria-label="States you picked">
          {value.map((a) => <button key={a} type="button" className="chip" aria-pressed="true" aria-label={`Remove ${name(a)}`} onClick={() => onToggle(a)}>{name(a)} ✕</button>)}
        </div>
      )}
      {showMap && us ? (
        <div style={{ marginTop: 10 }}>
          <svg viewBox={us.viewBox} role="group" aria-label="Map of the United States" style={{ width: "100%", height: "auto", display: "block" }}>
            {us.states.map((s) => (
              <path key={s.id} d={s.d} tabIndex={0} role="button" aria-pressed={on.has(s.id)} aria-label={s.n}
                fill={on.has(s.id) ? "var(--ink)" : "var(--surface)"} stroke="#9aa5b4" strokeWidth={1.4} style={{ cursor: "pointer", outline: "none" }}
                onClick={() => onToggle(s.id)} onMouseEnter={() => setHover(s.n)} onMouseLeave={() => setHover("")}
                onFocus={() => setHover(s.n)} onBlur={() => setHover("")}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onToggle(s.id); } }} />
            ))}
            {us.states.filter((s) => s.area > 2600).map((s) => (
              <text key={"t" + s.id} x={s.cx} y={s.cy} textAnchor="middle" dominantBaseline="central" fontSize={21} fontWeight={700}
                fill={on.has(s.id) ? "#fff" : "#4a5668"} style={{ pointerEvents: "none" }}>{s.id}</text>
            ))}
            {/* DC is too small to tap on a country map, so it gets its own larger circle. */}
            {us.states.filter((s) => s.id === "DC").map((s) => (
              <g key="dc" style={{ cursor: "pointer" }} onClick={() => onToggle("DC")}>
                <circle cx={s.cx + 26} cy={s.cy + 14} r={14} fill={on.has("DC") ? "var(--ink)" : "var(--surface)"} stroke="var(--ink)" strokeWidth={1.2} role="button" tabIndex={0} aria-pressed={on.has("DC")} aria-label="District of Columbia"
                  onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onToggle("DC"); } }} />
                <text x={s.cx + 26} y={s.cy + 14} textAnchor="middle" dominantBaseline="central" fontSize={13} fontWeight={700} fill={on.has("DC") ? "#fff" : "var(--ink)"} style={{ pointerEvents: "none" }}>DC</text>
              </g>
            ))}
          </svg>
          <p className="muted small" style={{ minHeight: "1.4em", margin: "6px 0 0" }} aria-live="polite">{hover || "Tap a state to add it. Tap again to remove it. You can pick more than one."}</p>
        </div>
      ) : (
        <div className="chips">
          {STATES.map((o) => <button key={o} type="button" className="chip" aria-pressed={on.has(o)} onClick={() => onToggle(o)}>{o}</button>)}
        </div>
      )}
    </div>
  );
}
