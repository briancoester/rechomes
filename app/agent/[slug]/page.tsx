import Link from "next/link";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import SignIn from "@/components/SignIn";
import { GOAL_ORDER, GOAL_TEXT, GoalIcon } from "@/lib/icons";
import { SITE, fullName, getPublicAgent, phoneDisplay, photoUrl, roleLabel } from "@/lib/agent";

const AREAS_DEFAULT = "Maryland, DC and Virginia";
const trim = (s: string, n: number) => (s.length <= n ? s : s.slice(0, n - 1).replace(/\s+\S*$/, "") + "…");

export async function generateMetadata({ params }: { params: { slug: string } }): Promise<Metadata> {
  const a = await getPublicAgent(params.slug);
  if (!a) return { title: "Agent not found", robots: { index: false, follow: false } };
  const name = fullName(a);
  const where = a.service_areas[0] || "MD, DC & VA";
  const title = trim(`${name} | ${a.title || roleLabel(a.role)} in ${where} | REC.Homes`, 62);
  const areas = a.service_areas.length ? a.service_areas.slice(0, 3).join(", ") : AREAS_DEFAULT;
  const description = trim(
    a.tagline ? `${a.tagline}. ${name} serves ${areas}.` : `${name} is a ${roleLabel(a.role).toLowerCase()} with ${a.brokerage || "Real Estate Connection"} serving ${areas}. Buy, sell, rent or finance with a simple online file. Start free.`,
    158,
  );
  const url = `${SITE()}/agent/${a.slug}`;
  const img = photoUrl(a.photo_path);
  return {
    metadataBase: new URL(SITE()),
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large", "max-snippet": -1 } },
    openGraph: { type: "profile", url, title, description, siteName: "REC.Homes", locale: "en_US", ...(img ? { images: [{ url: img, width: 900, height: 900, alt: `${name}, ${roleLabel(a.role).toLowerCase()}` }] } : {}) },
    twitter: { card: img ? "summary_large_image" : "summary", title, description, ...(img ? { images: [img] } : {}) },
  };
}

export default async function AgentPage({ params }: { params: { slug: string } }) {
  const a = await getPublicAgent(params.slug);
  if (!a) notFound();
  const name = fullName(a);
  const url = `${SITE()}/agent/${a.slug}`;
  const img = photoUrl(a.photo_path);
  const areas = a.service_areas.length ? a.service_areas : [];
  const areaText = areas.length ? areas.join(", ") : AREAS_DEFAULT;
  const tel = (a.public_phone || "").replace(/\D/g, "");
  const brokerage = a.brokerage || "Real Estate Connection";
  const paras = (a.bio || "").split(/\n{2,}/).map((x) => x.trim()).filter(Boolean);
  const socials = Object.values(a.social || {}).filter(Boolean);

  const ld = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "RealEstateAgent",
        "@id": `${url}#agent`,
        name, url, ...(img ? { image: img } : {}),
        description: a.bio ? trim(a.bio.replace(/\s+/g, " "), 300) : a.tagline || undefined,
        jobTitle: a.title || roleLabel(a.role),
        ...(tel ? { telephone: `+1${tel.slice(-10)}` } : {}),
        ...(a.public_email ? { email: a.public_email } : {}),
        areaServed: (areas.length ? areas : ["Maryland", "District of Columbia", "Virginia"]).map((n) => ({ "@type": "Place", name: n })),
        ...(a.languages.length ? { knowsLanguage: a.languages } : {}),
        ...(a.specialties.length ? { knowsAbout: a.specialties } : {}),
        worksFor: { "@type": "Organization", name: brokerage, url: SITE() },
        ...(a.license_number ? { identifier: a.license_number } : {}),
        ...(socials.length ? { sameAs: socials } : {}),
      },
      { "@type": "ProfilePage", "@id": `${url}#page`, url, name: `${name}, ${roleLabel(a.role)}`, mainEntity: { "@id": `${url}#agent` },
        ...(a.updated_at ? { dateModified: a.updated_at } : {}), inLanguage: "en-US" },
      { "@type": "BreadcrumbList", itemListElement: [
        { "@type": "ListItem", position: 1, name: "REC.Homes", item: `${SITE()}/` },
        { "@type": "ListItem", position: 2, name: "Agents", item: `${SITE()}/agent` },
        { "@type": "ListItem", position: 3, name, item: url },
      ] },
    ],
  };

  const facts: [string, string][] = [
    ...(a.years_experience ? [["Experience", `${a.years_experience} year${a.years_experience === 1 ? "" : "s"}`] as [string, string]] : []),
    ...(a.languages.length ? [["Languages", a.languages.join(", ")] as [string, string]] : []),
    ...(a.specialties.length ? [["Specialties", a.specialties.join(", ")] as [string, string]] : []),
    ["Brokerage", brokerage],
    ...(a.license_number ? [["License", a.license_number] as [string, string]] : []),
  ];

  return (
    <article className="stack agentpage">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, "\\u003c") }} />
      <nav aria-label="Breadcrumb" className="muted small">
        <Link href="/">REC.Homes</Link> › <Link href="/agent">Agents</Link> › <span aria-current="page">{name}</span>
      </nav>

      <header className="card agenthero">
        {img
          // eslint-disable-next-line @next/next/no-img-element
          ? <img className="avatar" src={img} width={160} height={160} alt={`${name}, ${roleLabel(a.role).toLowerCase()}`} fetchPriority="high" decoding="async" />
          : <div className="avatar ph" aria-hidden="true">{a.first_name[0]}</div>}
        <div>
          <p className="eyebrow">{a.title || roleLabel(a.role)} · {brokerage}</p>
          <h1>{name}</h1>
          <p className="lead" style={{ marginTop: 8 }}>{a.tagline || `Your real estate connection in ${areaText}.`}</p>
          {areas.length > 0 && <div className="chips" aria-label="Areas served">{areas.slice(0, 8).map((x) => <span className="tag" key={x}>{x}</span>)}</div>}
          <div className="actions" style={{ marginTop: 14, flexWrap: "wrap" }}>
            <a className="btn" href="#get-started-top">Get started with {a.first_name}</a>
            {tel && <a className="btn ghost" href={`tel:+1${tel.slice(-10)}`}>Call {phoneDisplay(a.public_phone)}</a>}
            {a.public_email && <a className="btn ghost" href={`mailto:${a.public_email}`}>Email</a>}
          </div>
        </div>
      </header>

      <section aria-labelledby="h-help">
        <h2 id="h-help">How {a.first_name} can help</h2>
        <p className="muted">Pick what you need. Each one opens a simple guided file you can finish at your own pace.</p>
        <div className="svc">
          {GOAL_ORDER.map((g) => (
            <a key={g} href={`?start=${g}#get-started-top`} className="tile" style={{ textDecoration: "none", color: "inherit" }}>
              <GoalIcon k={g} /><h3 style={{ fontSize: "1rem" }}>{GOAL_TEXT[g].label}</h3><span>{GOAL_TEXT[g].desc}</span>
            </a>
          ))}
        </div>
      </section>

      <section id="get-started-top" aria-label={`Get started with ${name}`} style={{ scrollMarginTop: 12 }}>
        <SignIn agent={{ slug: a.slug, name, first: a.first_name }} />
      </section>

      <section aria-labelledby="h-about" className="card">
        <h2 id="h-about">About {name}</h2>
        {paras.length ? paras.map((t, i) => <p key={i}>{t}</p>) : (
          <p>{a.first_name} is a {roleLabel(a.role).toLowerCase()} with {brokerage}, helping people buy, sell, rent and finance real estate in {areaText}.</p>
        )}
        <dl className="facts">
          {facts.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
        {socials.length > 0 && (
          <p className="small">{Object.entries(a.social).filter(([, u]) => u).map(([k, u], i) => (
            <span key={k}>{i ? " · " : ""}<a href={u} rel="noopener nofollow me" target="_blank">{k === "x" ? "X" : k[0].toUpperCase() + k.slice(1)}</a></span>
          ))}</p>
        )}
      </section>

      <section aria-labelledby="h-how">
        <h2 id="h-how">How it works</h2>
        <ol className="how">
          <li><b>Tell us your goal.</b> Choose buy, sell, rent or finance and share a few details. It takes about five minutes.</li>
          <li><b>Meet your agent.</b> {a.first_name} gets your file right away and reaches out to plan next steps.</li>
          <li><b>Stay on track.</b> Share documents securely, message your team and see every step in one place.</li>
        </ol>
      </section>

      <section aria-labelledby="h-faq">
        <h2 id="h-faq">Common questions</h2>
        <details className="card faq"><summary>Does it cost anything to get started?</summary>
          <p>No. Creating your file is free and there is no obligation. You decide when and whether to move forward.</p></details>
        <details className="card faq"><summary>Do I need a password?</summary>
          <p>No. We email you a 6-digit code each time you sign in, so there is nothing to remember or reset.</p></details>
        <details className="card faq"><summary>Who sees my information?</summary>
          <p>Only you and the professionals assigned to your file, {a.first_name} included. Documents are stored securely and are never public.</p></details>
        <details className="card faq"><summary>Where does {a.first_name} work?</summary>
          <p>{a.first_name} helps clients in {areaText}. Not sure whether your area is covered? Start anyway and ask.</p></details>
      </section>

      <p className="disclaim" style={{ textAlign: "left", padding: 0 }}>
        {name}{a.license_number ? `, License ${a.license_number}` : ""}, {brokerage}. Equal Housing Opportunity. Real estate guidance on this site does not replace advice from a licensed professional.
      </p>
    </article>
  );
}
