import { NextRequest } from "next/server";
import { handlers } from "@/auth";

// Inside the container Next sees its own address (0.0.0.0:3000), so Auth.js would redirect people there.
// Rebuild the request on the address the browser used (nginx on the server passes it in x-forwarded-*).
function viaHost(h: (req: NextRequest) => Promise<Response>) {
  return (req: NextRequest) => {
    const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
    if (!host) return h(req);
    const proto = req.headers.get("x-forwarded-proto") ?? "http";
    return h(new NextRequest(new URL(req.nextUrl.pathname + req.nextUrl.search, `${proto}://${host}`), req));
  };
}

export const GET = viaHost(handlers.GET);
export const POST = viaHost(handlers.POST);
