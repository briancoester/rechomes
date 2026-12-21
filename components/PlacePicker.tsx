"use client";
import { useEffect, useMemo, useState } from "react";

type Geo = { w: number; h: number; counties: { n: string; d: string }[]; cities: { n: string; c: number }[] };
const cache: Record<string, Geo | null> = {};
const NAMES: Record<string, string> = {};

/**
 * Where do you want to look? Pick a state, tap counties on its map, then for each county choose the whole
 * county or only certain cities in it. Everything picked is saved as plain text such as
 * "Montgomery County, MD" (whole county) or "Bethesda, MD" (one city).
 */
export default function PlacePicker({ id, label, hint, states, value, onChange }: {
  id: string; label: string; hint?: string; states: string[]; value: string[]; onChange: (v: string[]) => void;
}) {
  const [geo, setGeo] = useState<Geo | null | undefined>(undefined);
  const [mode, setMode] = useState<"map" | "list">("map");
  const [tab, setTab] = useState("");
  const [q, setQ] = useState(""); const [extra, setExtra] = useState(""); const [hover, setHover] = useState("");
  const [moreFor, setMoreFor] = useState<Record<number, boolean>>({});
  // Counties switched to "specific cities" but with no city picked yet (so they would not show up in the saved list).
  const [pending, setPending] = useState<Record<string, boolean>>({});

  const state = states.includes(tab) ? tab : states[0] ?? "";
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

  const sel = useMemo(() => new Set(value), [value]);
  const counties = geo?.counties ?? [];
  const citiesByCounty = useMemo(() => {
    const m = new Map<number, string[]>();
    (geo?.cities ?? []).forEach((c) => { if (!m.has(c.c)) m.set(c.c, []); m.get(c.c)!.push(c.n); });
    return m;
  }, [geo]);

  // What is picked in this state, by county.
  const whole = (i: number) => sel.has(key(counties[i].n));
  const pickedCities = (i: number) => (citiesByCounty.get(i) ?? []).filter((n) => sel.has(key(n)));
  const isSpecific = (i: number) => !whole(i) && (pickedCities(i).length > 0 || !!pending[`${state}:${i}`]);
  const chosen = (i: number) => whole(i) || isSpecific(i);
  const chosenList = counties.map((_, i) => i).filter(chosen);

  function without(keys: string[]) { const bad = new Set(keys); return value.filter((v) => !bad.has(v)); }
  function setPend(i: number, on: boolean) { setPending((p) => ({ ...p, [`${state}:${i}`]: on })); }

  function toggleCounty(i: number) {
    const cityKeys = (citiesByCounty.get(i) ?? []).map(key);
    if (chosen(i)) { onChange(without([key(counties[i].n), ...cityKeys])); setPend(i, false); }
    else onChange([...value, key(counties[i].n)]);
  }
  function chooseMode(i: number, m: "whole" | "specific") {
    const cityKeys = (citiesByCounty.get(i) ?? []).map(key);
    if (m === "whole") { onChange([...without(cityKeys), ...(whole(i) ? [] : [key(counties[i].n)])]); setPend(i, false); }
    else { onChange(without([key(counties[i].n)])); setPend(i, true); }
  }
  const toggleCity = (n: string) => onChange(sel.has(key(n)) ? without([key(n)]) : [...value, key(n)]);
  const removeAny = (v: string) => onChange(value.filter((x) => x !== v));

  function addExtra() {
    const v = extra.trim().replace(/\s+/g, " ");
    if (v && !sel.has(v)) onChange([...value, v]);
    setExtra("");
  }

  const needle = q.trim().toLowerCase();
  const countyMatches = counties.map((c, i) => ({ c, i })).filter(({ c }) => !needle || c.n.toLowerCase().includes(needle));
  const cityMatches = needle
    ? (geo?.cities ?? []).filter((c) => c.n.toLowerCase().includes(needle)).slice(0, 40) : [];
  void NAMES;

  return (
    <div className="f" role="group" aria-labelledby={id + "_l"}>
      <span id={id + "_l"} style={{ fontWeight: 500 }}>{label}</span>
      {hint && <span className="hint">{hint}</span>}

      {value.length > 0 && (
        <div className="chips" aria-label="Places you picked">
          {value.map((v) => <button key={v} type="button" className="chip" aria-pressed="true" aria-label={`Remove ${v}`} onClick={() => removeAny(v)}>{v} ✕</button>)}
        </div>
      )}

      {states.length > 1 && (
        <div className="chips" role="tablist" aria-label="State" style={{ marginTop: 10 }}>
          {states.map((st) => {
            const n = value.filter((v) => v.endsWith(`, ${st}`)).length;
            return <button key={st} type="button" role="tab" className="chip" aria-selected={st === state} aria-pressed={st === state}
              onClick={() => { setTab(st); setQ(""); }}>{st}{n ? ` (${n})` : ""}</button>;
          })}
        </div>
      )}

      {!state ? (
        <p className="muted small" style={{ marginTop: 8 }}>Pick one or more states above, then the counties and cities will show up here.</p>
      ) : geo === undefined ? (
        <p className="muted small" style={{ marginTop: 8 }}>Loading places…</p>
      ) : geo === null ? (
        <p className="muted small" style={{ marginTop: 8 }}>We don&apos;t have a map for this state yet. Type the places below.</p>
      ) : (
        <>
          <p className="n muted small" style={{ margin: "12px 0 0" }}>Step 1 · Pick counties in {state}</p>
          <div className="seg" style={{ marginTop: 6 }} role="group" aria-label="How to pick">
            <button type="button" aria-pressed={mode === "map"} onClick={() => setMode("map")}>Pick on the map</button>
            <button type="button" aria-pressed={mode === "list"} onClick={() => setMode("list")}>Pick from a list</button>
          </div>

          {mode === "map" ? (
            <div style={{ marginTop: 10 }}>
              <svg viewBox={`0 0 ${geo.w} ${geo.h}`} role="group" aria-label={`Counties in ${state}`} style={{ width: "100%", height: "auto", maxHeight: 380, display: "block" }}>
                {counties.map((c, i) => (
                  <path key={c.n} d={c.d} tabIndex={0} role="button" aria-pressed={chosen(i)} aria-label={c.n}
                    fill={whole(i) ? "var(--ink)" : isSpecific(i) ? "var(--brass)" : "var(--surface)"} stroke="#9aa5b4" strokeWidth={0.8}
                    style={{ cursor: "pointer", outline: "none" }}
                    onClick={() => toggleCounty(i)} onMouseEnter={() => setHover(c.n)} onMouseLeave={() => setHover("")}
                    onFocus={() => setHover(c.n)} onBlur={() => setHover("")}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); toggleCounty(i); } }} />
                ))}
              </svg>
              <p className="muted small" style={{ minHeight: "1.4em", margin: "6px 0 0" }} aria-live="polite">
                {hover || "Tap a county to add it. Dark = whole county, gold = certain cities only."}
              </p>
            </div>
          ) : (
            <div style={{ marginTop: 10 }}>
              <input id={id} type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search counties or cities" aria-label="Search counties or cities" />
              <div className="chips">
                {countyMatches.map(({ c, i }) => <button key={c.n} type="button" className="chip" aria-pressed={chosen(i)} onClick={() => toggleCounty(i)}>{c.n}</button>)}
              </div>
              {cityMatches.length > 0 && (<>
                <p className="n muted small" style={{ margin: "12px 0 0" }}>Cities that match</p>
                <div className="chips">
                  {cityMatches.map((c) => (
                    <button key={c.n} type="button" className="chip" aria-pressed={sel.has(key(c.n))} onClick={() => toggleCity(c.n)}>{c.n} <span style={{ opacity: .7 }}>({counties[c.c]?.n.replace(/ County$/, "")})</span></button>
                  ))}
                </div>
              </>)}
              {countyMatches.length === 0 && cityMatches.length === 0 && <p className="muted small" style={{ marginTop: 8 }}>No match. You can type it in the box below.</p>}
            </div>
          )}

          {chosenList.length > 0 && (
            <>
              <p className="n muted small" style={{ margin: "16px 0 0" }}>Step 2 · For each county, the whole county or certain cities</p>
              {chosenList.map((i) => {
                const list = citiesByCounty.get(i) ?? [];
                const spec = isSpecific(i);
                const shown = moreFor[i] ? list : list.slice(0, 40);
                return (
                  <div key={counties[i].n} className="card" style={{ marginTop: 8, padding: "12px 14px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
                      <b>{counties[i].n}</b>
                      <button type="button" className="linkbtn" onClick={() => toggleCounty(i)} aria-label={`Remove ${counties[i].n}`}>Remove</button>
                    </div>
                    <div className="seg" style={{ marginTop: 8 }} role="group" aria-label={`${counties[i].n}: whole county or certain cities`}>
                      <button type="button" aria-pressed={!spec} onClick={() => chooseMode(i, "whole")}>Whole county</button>
                      <button type="button" aria-pressed={spec} disabled={list.length === 0} onClick={() => chooseMode(i, "specific")}>Certain cities</button>
                    </div>
                    {list.length === 0 && <p className="muted small" style={{ margin: "8px 0 0" }}>No cities listed here. Type a city in the box below if you want one.</p>}
                    {spec && (
                      <div style={{ marginTop: 8 }}>
                        <div className="chips" style={{ marginTop: 0 }}>
                          {shown.map((n) => <button key={n} type="button" className="chip" aria-pressed={sel.has(key(n))} onClick={() => toggleCity(n)}>{n}</button>)}
                        </div>
                        {!moreFor[i] && list.length > shown.length && (
                          <button type="button" className="linkbtn" style={{ marginTop: 8 }} onClick={() => setMoreFor({ ...moreFor, [i]: true })}>Show all {list.length} cities</button>
                        )}
                        {pickedCities(i).length === 0 && <p className="muted small" style={{ margin: "8px 0 0" }}>Pick at least one city, or switch back to the whole county.</p>}
                      </div>
                    )}
                  </div>
                );
              })}
            </>
          )}
        </>
      )}

      <div style={{ display: "flex", gap: 8, marginTop: 14 }}>
        <input type="text" value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="Or type a place: neighborhood, ZIP code, city"
          aria-label="Add another place" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addExtra(); } }} />
        <button type="button" className="btn ghost" style={{ width: "auto", flex: "none" }} onClick={addExtra}>Add</button>
      </div>
    </div>
  );
}
