"use client";
import { STATES, type Field as F } from "@/lib/framework";
import PlacePicker from "./PlacePicker";
import StatePicker from "./StatePicker";
import { mustHaveSuggestions } from "@/lib/suggest";

type Props = { f: F; value: any; onChange: (k: string, v: any) => void; data?: Record<string, any> };

export default function Field({ f, value, onChange, data }: Props) {
  const id = "f_" + f.k;
  const set = (v: any) => onChange(f.k, v);
  const hint = f.hint ? <span className="hint">{f.hint}</span> : null;
  const wrap = (inner: React.ReactNode) => (
    <label className="f" htmlFor={id}>{f.l}{hint}{inner}</label>
  );
  // Button groups are not a single control, so label them as a group rather than with <label>.
  const group = (inner: React.ReactNode) => (
    <div className="f" role="group" aria-labelledby={id + "_l"}>
      <span id={id + "_l"} style={{ fontWeight: 500 }}>{f.l}</span>{hint}{inner}
    </div>
  );

  switch (f.t) {
    case "states": {
      // Older answers held one state as text; keep it as the first pick.
      const arr: string[] = Array.isArray(value) ? value : value ? [String(value)] : [];
      return (
        <StatePicker id={id} label={f.l} hint={f.hint} value={arr} onToggle={(o) => {
          const on = arr.includes(o);
          set(on ? arr.filter((x) => x !== o) : [...arr, o]);
          // Taking a state off also takes its counties and cities off the list.
          if (on && data && Array.isArray(data.areas)) onChange("areas", data.areas.filter((a: string) => !a.endsWith(`, ${o}`)));
        }} />
      );
    }
    case "places": {
      // Older answers were free text; keep them as one entry so nothing is lost.
      const arr: string[] = Array.isArray(value) ? value : value ? [String(value)] : [];
      const sv = data?.state;
      const states: string[] = Array.isArray(sv) ? sv : sv ? [String(sv)] : [];
      return <PlacePicker id={id} label={f.l} hint={f.hint} states={states} value={arr} onChange={(v) => set(v)} />;
    }
    case "head":
      return <h3 className="grouphead">{f.l}</h3>;
    case "textarea":
      return wrap(<textarea id={id} value={value ?? ""} onChange={(e) => set(e.target.value)} />);
    case "select":
      return wrap(
        <select id={id} value={value ?? ""} onChange={(e) => set(e.target.value)}>
          <option value="">Choose one</option>
          {f.o!.map((o) => <option key={o}>{o}</option>)}
        </select>
      );
    case "state":
      return wrap(
        <select id={id} value={value ?? ""} onChange={(e) => set(e.target.value)}>
          <option value="">—</option>
          {STATES.map((o) => <option key={o}>{o}</option>)}
        </select>
      );
    case "number":
      return wrap(<input id={id} type="number" min="0" step={f.step} value={value ?? ""} onChange={(e) => set(e.target.value)} />);
    case "money":
      return wrap(<input id={id} type="text" inputMode="numeric" placeholder="$" value={value ?? ""} onChange={(e) => set(e.target.value)} />);
    case "zip":
      return wrap(<input id={id} type="text" inputMode="numeric" maxLength={5} value={value ?? ""} onChange={(e) => set(e.target.value)} />);
    case "date":
      return wrap(<input id={id} type="date" value={value ?? ""} onChange={(e) => set(e.target.value)} />);
    case "seg":
      return group(
        <div className="seg" style={{ marginTop: 8, display: "flex" }}>
          {f.o!.map((o) => (
            <button key={o} type="button" aria-pressed={value === o} onClick={() => set(o)}>{o}</button>
          ))}
        </div>
      );
    case "multi": {
      const arr: string[] = Array.isArray(value) ? value : [];
      return group(
        <div className="chips">
          {f.o!.map((o) => (
            <button
              key={o} type="button" className="chip" aria-pressed={arr.includes(o)}
              onClick={() => set(arr.includes(o) ? arr.filter((x) => x !== o) : [...arr, o])}
            >{o}</button>
          ))}
        </div>
      );
    }
    case "mustdyn": {
      const arr: string[] = Array.isArray(value) ? value : [];
      const { picks, rest, summary } = mustHaveSuggestions(data ?? {});
      const chip = (o: string) => (
        <button key={o} type="button" className="chip" aria-pressed={arr.includes(o)}
          onClick={() => set(arr.includes(o) ? arr.filter((x) => x !== o) : [...arr, o])}>{o}</button>
      );
      return group(
        <>
          {summary && <p className="muted small" style={{ margin: "6px 0 0" }}>For a {summary}, people often care about:</p>}
          <div className="chips" style={{ marginTop: 8 }}>{picks.map(chip)}</div>
          <details className="morechips" open={arr.some((x) => rest.includes(x))}>
            <summary>More ideas</summary>
            <div className="chips" style={{ marginTop: 8 }}>{rest.map(chip)}</div>
          </details>
        </>
      );
    }
    case "grid": {
      const g: Record<string, string> = value && typeof value === "object" ? value : {};
      return (
        <>
          <div className="f" id={id + "_l"} style={{ fontWeight: 500 }}>{f.l}{hint}</div>
          {f.rows!.map((r) => (
            <div className="gridrow" key={r}>
              <span>{r}</span>
              <span className="seg" role="group" aria-label={r}>
                {f.o!.map((o) => (
                  <button key={o} type="button" aria-pressed={g[r] === o}
                    onClick={() => set({ ...g, [r]: o })}>{o}</button>
                ))}
              </span>
            </div>
          ))}
        </>
      );
    }
    default:
      return wrap(<input id={id} type="text" value={value ?? ""} onChange={(e) => set(e.target.value)} />);
  }
}
