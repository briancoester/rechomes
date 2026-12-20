"use client";

export type Jump = { id: string; label: string; count?: number };

/** Chips that scroll to a section of the page, opening it first if it is a collapsed section. */
export default function JumpNav({ items }: { items: Jump[] }) {
  function go(e: React.MouseEvent, id: string) {
    e.preventDefault();
    const el = document.getElementById(id);
    if (!el) return;
    if (el instanceof HTMLDetailsElement) el.open = true;
    el.scrollIntoView({ behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
    history.replaceState(null, "", `#${id}`);
    el.setAttribute("tabindex", "-1"); (el as HTMLElement).focus({ preventScroll: true });
  }
  return (
    <nav aria-label="Jump to a section" style={{ marginTop: 10 }}>
      <p className="n muted small" style={{ margin: "0 0 6px" }}>Jump to</p>
      <div className="chips" style={{ marginTop: 0 }}>
        {items.map((i) => (
          <a key={i.id} href={`#${i.id}`} className="chip" style={{ textDecoration: "none", display: "inline-flex", alignItems: "center", minHeight: 40 }} onClick={(e) => go(e, i.id)}>
            {i.label}{i.count ? ` (${i.count})` : ""}
          </a>
        ))}
      </div>
    </nav>
  );
}
