"use client";
import { useEffect, useMemo, useState } from "react";

type Geo = { w: number; h: number; counties: { n: string; d: string }[]; cities: string[] };
const cache: Record<string, Geo | null> = {};

/** Pick any number of counties and cities in a state, from a list or by tapping a map. Value is a list of names. */
export default function PlacePicker({ id, label, hint, states, value, onChange }: {
  id: string; label: string; hint?: string; states: string[]; value: string[]; onChange: (v: string[]) => void;
}) {
  const [geo, setGeo] = useState<Geo | null | undefined>(undefined);
  const [mode, setMode] = useState<"list" | "map">("list");
  const [q, setQ] = useState(""); const [extra, setExtra] = useState(""); const [more, setMore] = useState(false);
  const [hover, setHover] = useState("");
  const [tab, setTab] = useState("");
  // The state being shown: the chosen tab if it is still picked, otherwise the first state picked.
  const state = states.includes(tab) ? tab : states[0] ?? "";
  const multi = states.length > 1;
  // Places are saved with their state ("Montgomery County, MD") so same-named places in two states never clash.
  const key = (n: string) => `${n}, ${state}`;

  useEffect(() => {
    if (!state) { setGeo(undefined); return; }
    if (state in cache) { setGeo(cache[state]); return; }
    setGeo(undefined);
    let live = true;
    fetch(`/geo/${state}.json`).then((r) => (r.ok ? r.json() : null)).catch(() => null)
      .then((j) => { cache[state] = j; if (live) setGeo(j); });
    return () => { live = false; };
  }, [state]);

  const sel = new Set(value);
  const toggle = (n: string) => { const k = key(n); onChange(sel.has(k) ? value.filter((x) => x !== k) : [...value, k]); };
  const isOn = (n: string) => sel.has(key(n));
  const needle = q.trim().toLowerCase();
  const counties = useMemo(() => (geo?.counties ?? []).filter((c) => !needle || c.n.toLowerCase().includes(needle)), [geo, needle]);
  const cities = useMemo(() => (geo?.cities ?? []).filter((c) => !needle || c.toLowerCase().includes(needle)), [geo, needle]);
  const LIMIT = 60;
  const shownCities = more || needle ? cities : cities.slice(0, LIMIT);

  function addExtra() {
    const v = extra.trim().replace(/\s+/g, " ");
    if (v && !sel.has(v)) onChange([...value, v]);
    setExtra("");
  }

  return (
    <div className="f" role="group" aria-labelledby={id + "_l"}>
      <span id={id + "_l"} style={{ fontWeight: 500 }}>{label}</span>
      {hint && <span className="hint">{hint}</span>}

      {value.length > 0 && (
        <div className="chips" aria-label="Places you picked">
          {value.map((n) => (
            <button key={n} type="button" className="chip" aria-pressed="true" onClick={() => toggle(n)} aria-label={`Remove ${n}`}>{n} ✕</button>
          ))}
        </div>
      )}

      {multi && (
            <div className="chips" role="tablist" aria-label="State" style={{ marginTop: 10 }}>
              {states.map((st) => {
                const n = value.filter((v) => v.endsWith(`, ${st}`)).length;
                return <button key={st} type="button" role="tab" className="chip" aria-selected={st === state} aria-pressed={st === state} onClick={() => { setTab(st); setQ(""); setMore(false); }}>{st}{n ? ` (${n})` : ""}</button>;
              })}
            </div>
          )}

      {!state ? (
        <p className="muted small" style={{ marginTop: 8 }}>Choose one or more states above and the counties and cities will show up here.</p>
      ) : geo === undefined ? (
        <p className="muted small" style={{ marginTop: 8 }}>Loading places…</p>
      ) : geo === null ? (
        <p className="muted small" style={{ marginTop: 8 }}>We don&apos;t have a list for this state yet. Type the places below.</p>
      ) : (
        <>
          <div className="seg" style={{ marginTop: 10, display: "flex" }} role="group" aria-label="How to pick">
            <button type="button" aria-pressed={mode === "list"} onClick={() => setMode("list")}>Pick from a list</button>
            <button type="button" aria-pressed={mode === "map"} onClick={() => setMode("map")}>Pick on the map</button>
          </div>

          {mode === "map" ? (
            <div style={{ marginTop: 10 }}>
              <svg viewBox={`0 0 ${geo.w} ${geo.h}`} role="group" aria-label={`Counties in ${state}`} style={{ width: "100%", height: "auto", maxHeight: 360, display: "block" }}>
                {geo.counties.map((c) => (
                  <path key={c.n} d={c.d} tabIndex={0} role="button" aria-pressed={isOn(c.n)} aria-label={c.n}
                    fill={isOn(c.n) ? "var(--ink)" : "var(--surface)"} stroke="var(--line)" strokeWidth={0.8} style={{ cursor: "pointer", outline: "none" }}
                    onClick={() => toggle(c.n)} onMouseEnter={() => setHover(c.n)} onMouseLeave={() => setHover("")}
                    onFocus={() => setHover(c.n)} onBlur={() => setHover("")}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggle(c.n); } }} />
                ))}
              </svg>
              <p className="muted small" style={{ minHeight: "1.4em", margin: "6px 0 0" }} aria-live="polite">{hover || "Tap a county to add it. Tap again to remove it."}</p>
            </div>
          ) : (
            <div style={{ marginTop: 10 }}>
              <input id={id} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search counties and cities" aria-label="Search counties and cities" />
              {counties.length > 0 && (<>
                <p className="n muted small" style={{ margin: "12px 0 0" }}>Counties</p>
                <div className="chips">
                  {counties.map((c) => <button key={c.n} type="button" className="chip" aria-pressed={isOn(c.n)} onClick={() => toggle(c.n)}>{c.n}</button>)}
                </div>
              </>)}
              {shownCities.length > 0 && (<>
                <p className="n muted small" style={{ margin: "12px 0 0" }}>Cities and towns</p>
                <div className="chips">
                  {shownCities.map((c) => <button key={c} type="button" className="chip" aria-pressed={isOn(c)} onClick={() => toggle(c)}>{c}</button>)}
                </div>
                {!needle && !more && cities.length > LIMIT && (
                  <button type="button" className="linkbtn" style={{ marginTop: 8 }} onClick={() => setMore(true)}>Show all {cities.length} cities</button>
                )}
              </>)}
              {counties.length === 0 && shownCities.length === 0 && <p className="muted small" style={{ marginTop: 8 }}>No match. You can add it below.</p>}
            </div>
          )}
        </>
      )}

      <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
        <input type="text" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="Add a neighborhood, ZIP code or other place"
          aria-label="Add another place" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addExtra(); } }} />
        <button type="button" className="btn ghost" style={{ width: "auto", flex: "none" }} onClick={addExtra}>Add</button>
      </div>
    </div>
  );
}
