import { createServerClient, type CookieOptionsWithName } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED = ["/portal", "/file", "/start", "/admin"];
// /invite/* is deliberately public — the token in the URL is the credential.

export async function middleware(req: NextRequest) {
  let res = NextResponse.next({ request: req });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => req.cookies.getAll(),
        setAll: (list: { name: string; value: string; options?: CookieOptionsWithName }[]) => {
          list.forEach(({ name, value }) => req.cookies.set(name, value));
          res = NextResponse.next({ request: req });
          list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
        },
      },
    }
  );

  // getUser() validates with the auth server and refreshes the session cookie.
  const { data: { user } } = await supabase.auth.getUser();

  if (PROTECTED.some((p) => req.nextUrl.pathname.startsWith(p)) && !user) {
    const url = req.nextUrl.clone();
    // Team pages have their own front door; everything else goes to the client sign-in.
    const staffArea = req.nextUrl.pathname.startsWith("/admin");
    url.pathname = staffArea ? "/staff" : "/";
    url.search = "";
    if (!staffArea) url.searchParams.set("next", req.nextUrl.pathname);
    return NextResponse.redirect(url);
  }
  return res;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|webp)$).*)"],
};
