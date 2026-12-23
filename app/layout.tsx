import "./globals.css";
import Link from "next/link";
import type { Metadata, Viewport } from "next";
import { getMe, isStaffRole } from "@/lib/auth";

export const metadata: Metadata = {
  metadataBase: new URL((process.env.NEXT_PUBLIC_SITE_URL || "https://my.rec.homes").replace(/\/$/, "")),
  title: "My.REC.Homes",
  description: "One account. One local team. Every real estate need. Buy, sell, rent, finance or list a rental in Maryland, DC and Northern Virginia.",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const me = await getMe();
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap"
          rel="stylesheet"
        />
      </head>
      <body>
        <div className="wrap">
          <header className="bar">
            <Link className="brand" href={isStaffRole(me?.role) ? "/admin" : "/portal"}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/rec-homes-logo.png" alt="rec.homes" />
              <span className="brand-sub">my.rec.homes</span>
            </Link>
            {!me && (
              <nav className="nav" aria-label="Main">
                <Link className="linkbtn" href="/calculators">Calculators</Link>
                <a className="loginlink" href="/#signin">Client login</a>
              </nav>
            )}
            {me && (
              <nav className="nav" aria-label="Main">
                {isStaffRole(me.role) && (
                  <>
                    <Link className="linkbtn" href="/admin">Files</Link>
                    <Link className="linkbtn" href="/admin/profile">My page</Link>
                    {me.role === "admin" && <Link className="linkbtn" href="/admin/team">Team</Link>}
                    <Link className="linkbtn" href="/portal">My portal</Link>
                  </>
                )}
                <Link className="linkbtn" href="/calculators">Calculators</Link>
                <form action="/auth/signout" method="post">
                  <button className="linkbtn" type="submit">Sign out</button>
                </form>
              </nav>
            )}
          </header>
          {children}
        </div>
        <footer className="wrap disclaim" style={{ paddingTop: 0 }}>
          Real Estate Connection · Coester Real Estate Services, LLC · Equal Housing Opportunity
          {(process.env.NEXT_PUBLIC_PRIVACY_URL || process.env.NEXT_PUBLIC_TERMS_URL) && (
            <>
              <br />
              {process.env.NEXT_PUBLIC_PRIVACY_URL && <a href={process.env.NEXT_PUBLIC_PRIVACY_URL} target="_blank" rel="noopener">Privacy</a>}
              {process.env.NEXT_PUBLIC_PRIVACY_URL && process.env.NEXT_PUBLIC_TERMS_URL && " · "}
              {process.env.NEXT_PUBLIC_TERMS_URL && <a href={process.env.NEXT_PUBLIC_TERMS_URL} target="_blank" rel="noopener">Terms</a>}
            </>
          )}
        </footer>
      </body>
    </html>
  );
}
