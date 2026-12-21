"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Field from "./Field";
import { journey, missingFields, visible, type Field as F } from "@/lib/framework";

/**
 * One renderer for all five journeys. Everything it draws comes from framework/journeys.json.
 * The file is created after screen one, so a client who stops halfway is still a real record.
 */
export default function IntakeForm({
  journeyKey, fileId, initialData, startStep, queue = [], backTo,
}: { journeyKey: string; fileId?: string; initialData?: Record<string, any>; startStep?: number; queue?: string[]; backTo?: string }) {
  const J = journey(journeyKey);
  const router = useRouter();
  const [data, setData] = useState<Record<string, any>>(initialData ?? {});
  const [i, setI] = useState(Math.min(startStep ?? 0, J.steps.length - 1));
  const [id, setId] = useState<string | undefined>(fileId);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  // After this file, continue to the next goal the person chose (if any), else open the file.
  const after = (fid: string | null) =>
    backTo ? backTo : queue.length ? `/start/${queue[0]}${queue.length > 1 ? `?q=${queue.slice(1).join(",")}` : ""}` : fid ? `/file/${fid}` : "/portal";

  const step = J.steps[i];
  const last = i === J.steps.length - 1;
  const shown = step.fields.filter((f) => visible(f, data));
  const onChange = (k: string, v: any) => setData((d) => ({ ...d, [k]: v }));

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
    if (missing.length) {
      setErr("Still needed: " + missing.map((f: F) => f.l.replace(/\?$/, "")).join(", "));
      return;
    }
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

      {rows.map((group, n) => (
        group.length === 1
          ? <Field key={group[0].k} f={group[0]} value={data[group[0].k]} onChange={onChange} data={data} />
          : <div key={n} className={group.length === 3 ? "row3" : "row"}>
              {group.map((f) => <Field key={f.k} f={f} value={data[f.k]} onChange={onChange} data={data} />)}
            </div>
      ))}

      <p className="err" role="alert">{err}</p>
      <div className="actions">
        <button className="btn ghost" disabled={busy}
          onClick={() => (i === 0 ? router.push(backTo ?? (id ? `/file/${id}` : "/portal")) : setI(i - 1))}>
          Back
        </button>
        <button className="btn" onClick={next} disabled={busy}>{last ? (queue.length ? "Next goal" : "Done") : "Continue"}</button>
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
