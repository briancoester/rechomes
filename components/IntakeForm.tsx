"use client";
import { Fragment, useState } from "react";
import { useRouter } from "next/navigation";
import Field from "./Field";
import { journey, missingFields, visible, hasValue, money, type Field as F } from "@/lib/framework";

/**
 * One renderer for all five journeys. Everything it draws comes from framework/journeys.json.
 * The file is created after screen one, so a client who stops halfway is still a real record.
 */
export default function IntakeForm({
  journeyKey, fileId, initialData, startStep, queue = [], backTo, staff = false,
}: { journeyKey: string; fileId?: string; initialData?: Record<string, any>; startStep?: number; queue?: string[]; backTo?: string; staff?: boolean }) {
  const J = journey(journeyKey);
  const router = useRouter();
  const [data, setData] = useState<Record<string, any>>(initialData ?? {});
  const [i, setI] = useState(Math.min(startStep ?? 0, J.steps.length - 1));
  const [id, setId] = useState<string | undefined>(fileId);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState<string[]>([]);
  const [skipped, setSkipped] = useState<string[]>([]);

  // After this file, continue to the next goal the person chose (if any), else open the file.
  const after = (fid: string | null) =>
    backTo ? backTo : queue.length ? `/start/${queue[0]}${queue.length > 1 ? `?q=${queue.slice(1).join(",")}` : ""}` : fid ? `/file/${fid}` : "/portal";

  const step = J.steps[i];
  const last = i === J.steps.length - 1;
  const shown = step.fields.filter((f) => visible(f, data));
  const onChange = (k: string, v: any) => { setData((d) => ({ ...d, [k]: v })); setBad((b) => b.filter((x) => x !== k)); setErr(""); };

  async function save(): Promise<string | null> {
    const res = await fetch(id ? "/api/step" : "/api/files", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ fileId: id, journey: journeyKey, data, stepIndex: i }),
    });
    if (!res.ok) { setErr((await res.json()).error ?? "Could not save. Try again."); return null; }
    const json = await res.json();
    if (json.fileId && !id) setId(json.fileId);
    return json.fileId ?? id ?? null;
  }

  async function next() {
    const missing = missingFields(step, data);
    if (missing.length && !(staff && skipped.join() === missing.map((f) => f.k).join())) {
      setErr("Still needed: " + missing.map((f: F) => f.l.replace(/\?$/, "")).join(", ") + (staff ? ". Tap Continue again to skip them for now." : ""));
      if (staff) setSkipped(missing.map((f) => f.k));
      setBad(missing.map((f) => f.k));
      document.getElementById("f_" + missing[0].k)?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    setBad([]);
    setErr(""); setBusy(true);
    const savedId = await save();
    setBusy(false);
    if (!savedId) return;
    if (last) router.push(after(savedId));
    else { setI(i + 1); window.scrollTo({ top: 0 }); }
  }

  async function later() {
    setBusy(true);
    const savedId = await save();
    setBusy(false);
    router.push(after(savedId));
  }

  // Lay half-width fields out two or three to a row, the way the prototype does.
  const rows: F[][] = [];
  for (let n = 0; n < shown.length; ) {
    const f = shown[n];
    if (f.half && shown[n + 1]?.half) {
      const group = [f, shown[n + 1]];
      if (shown[n + 2]?.half) group.push(shown[n + 2]);
      rows.push(group); n += group.length;
    } else { rows.push([f]); n++; }
  }

  return (
    <div>
      <div className="progress" aria-hidden="true">
        {J.steps.map((_, n) => <i key={n} className={n <= i ? "on" : ""} />)}
      </div>
      <div className="steplabel">
        {J.label} · step {i + 1} of {J.steps.length}{id ? " · saved as you go" : ""}
      </div>
      <h1>{step.title}</h1>
      {step.note && <p className="muted">{step.note}</p>}

      {step.review && (
        <div className="review">
          {J.steps.slice(0, i).map((st, si) => {
            const items = st.fields.filter((f) => f.t !== "head" && visible(f, data) && hasValue(data[f.k])).map((f) => {
              const v = data[f.k];
              const shownV = Array.isArray(v) ? v.join(", ") : v && typeof v === "object" ? Object.entries(v).map(([k, x]) => `${k}: ${x}`).join(" · ") : f.t === "money" ? money(v) || String(v) : String(v);
              return [f.l.replace(/\?$/, ""), shownV] as [string, string];
            });
            const gaps = missingFields(st, data);
            return (
              <div className="rsec" key={st.title}>
                <div className="rhead"><h3>{st.title}</h3><button type="button" className="linkbtn" onClick={() => { setI(si); window.scrollTo({ top: 0 }); }}>Edit</button></div>
                {gaps.length > 0 && <p className="err" style={{ margin: "6px 0 0" }}>Missing: {gaps.map((g) => g.l.replace(/\?$/, "")).join(", ")}</p>}
                <dl>{items.map(([k, v]) => <Fragment key={k}><dt>{k}</dt><dd>{v}</dd></Fragment>)}</dl>
              </div>
            );
          })}
          <p className="muted small" style={{ marginTop: 14 }}>When you finish, this is saved to the file, {staff ? "the client gets a copy by email, " : "you get a copy by email, "}and the REC team is notified.</p>
        </div>
      )}

      {rows.map((group, n) => (
        group.length === 1
          ? <div key={group[0].k} className={bad.includes(group[0].k) ? "fielderr" : undefined}><Field f={group[0]} value={data[group[0].k]} onChange={onChange} data={data} /></div>
          : <div key={n} className={group.length === 3 ? (group.every((g) => g.t === "select") ? "row3 eq" : "row3") : "row"}>
              {group.map((f) => <Field key={f.k} f={f} value={data[f.k]} onChange={onChange} data={data} />)}
            </div>
      ))}

      <p className="err" role="alert">{err}</p>
      <div className="actions">
        <button className="btn ghost" disabled={busy}
          onClick={() => (i === 0 ? router.push(backTo ?? (id ? `/file/${id}` : "/portal")) : setI(i - 1))}>
          Back
        </button>
        <button className="btn" onClick={next} disabled={busy}>{last ? (step.review ? (queue.length ? "Save and go to next goal" : "Save and finish") : queue.length ? "Next goal" : "Done") : "Continue"}</button>
      </div>
      {id ? (
        <button className="linkbtn" style={{ display: "block", margin: "12px auto 0" }} onClick={later}>
          {queue.length ? "Save and go to next goal" : "Save and finish later"}
        </button>
      ) : (
        <p className="disclaim">
          Answer this one screen and we&apos;ll open your file. The rest can wait until you&apos;re ready.
        </p>
      )}
    </div>
  );
}
