"use client";
import { supabaseBrowser } from "@/lib/supabase/client";
import { offerFacts, OFFER_STATUS, usd, type OfferRow } from "@/lib/offerText";

export type ClientOffer = OfferRow & { docs: { id: string; name: string }[] };

/** What the seller sees: each offer's terms and its documents, read only. */
export default function ClientOffers({ offers }: { offers: ClientOffer[] }) {
  const supabase = supabaseBrowser();
  async function open(id: string) {
    const { data: d } = await supabase.from("documents").select("storage_path").eq("id", id).single();
    if (!d) return;
    const { data } = await supabase.storage.from("documents").createSignedUrl(d.storage_path, 60);
    if (data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener");
  }
  return (
    <div className="stack">
      <h2 style={{ margin: 0 }}>Offers on your home</h2>
      <p className="muted small" style={{ margin: 0 }}>Your agent adds each offer here with its terms. Your agent will go over them with you.</p>
      {offers.map((o) => (
        <div key={o.id} className="card" style={{ padding: "14px 16px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "baseline", flexWrap: "wrap" }}>
            <b style={{ fontSize: "1.3rem" }}>{usd(o.amount)}</b>
            <span className="tag">{OFFER_STATUS[o.status] ?? o.status}</span>
          </div>
          <dl className="kv" style={{ marginTop: 8 }}>
            {offerFacts(o).filter(([k]) => k !== "Offer amount").map(([k, v]) => (<div key={k} style={{ display: "contents" }}><dt>{k}</dt><dd>{v}</dd></div>))}
          </dl>
          {o.docs.length > 0 && <div className="actions" style={{ flexWrap: "wrap", marginTop: 8 }}>
            {o.docs.map((d) => <button key={d.id} type="button" className="btn ghost sm" onClick={() => open(d.id)}>{d.name}</button>)}</div>}
        </div>
      ))}
    </div>
  );
}
