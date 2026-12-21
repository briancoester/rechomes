/** Horizontal progress for a file: where you've been, where you are, what's next. Pure markup, works on any page. */
export default function StageTracker({ stages, index, variant = "full", lost = false }: {
  stages: [string, string][]; index: number; variant?: "full" | "compact"; lost?: boolean;
}) {
  const n = stages.length;
  const cur = Math.max(0, Math.min(index, n - 1));
  const last = cur === n - 1;
  const prev = cur > 0 ? stages[cur - 1] : null;
  const next = !last ? stages[cur + 1] : null;
  const pct = n > 1 ? Math.round((cur / (n - 1)) * 100) : 100;

  return (
    <section className={`stk ${variant}${lost ? " lost" : ""}`} aria-label={`Progress: step ${cur + 1} of ${n}, ${stages[cur][0]}`}>
      <div className="stk-head">
        <span className="stk-count">Step {cur + 1} of {n}</span>
        <b className="stk-now">{stages[cur][0]}</b>
      </div>
      <ol className="stk-track" style={{ ["--pct" as any]: `${pct}%` }}>
        {stages.map(([title], k) => (
          <li key={title} className={k < cur ? "done" : k === cur ? "now" : ""} aria-current={k === cur ? "step" : undefined}>
            <span className="dot" aria-hidden="true">{k < cur ? "✓" : k + 1}</span>
            {variant === "full" && <span className="lab">{title}</span>}
          </li>
        ))}
      </ol>
      {variant === "full" ? (
        <div className="stk-trio">
          <div className="was"><small>Where you've been</small><b>{prev ? prev[0] : "You're at the start"}</b></div>
          <div className="is"><small>You are here</small><b>{stages[cur][0]}</b><span>{stages[cur][1]}</span></div>
          <div className="will"><small>Coming up</small><b>{next ? next[0] : "You've reached the finish"}</b>{next && <span>{next[1]}</span>}</div>
        </div>
      ) : (
        <p className="stk-line">{next ? <>Next up: <b>{next[0]}</b></> : "All steps complete"}</p>
      )}
      {variant === "full" && (
        <details className="stk-all">
          <summary>See every step</summary>
          <ol className="miles">
            {stages.map(([title, desc], k) => (
              <li key={title} className={k < cur ? "done" : k === cur ? "now" : ""}><div><b>{title}</b><span>{desc}</span></div></li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}
