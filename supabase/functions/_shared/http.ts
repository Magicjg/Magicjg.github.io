export function corsHeaders(origin: string | null): Record<string, string> {
  const configuredOrigin = Deno.env.get("APP_URL")?.replace(/\/$/, "");
  const headers: Record<string, string> = {
    "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Vary": "Origin",
    "Cache-Control": "no-store",
    "Referrer-Policy": "no-referrer",
    "X-Content-Type-Options": "nosniff",
  };

  if (configuredOrigin && origin === configuredOrigin) headers["Access-Control-Allow-Origin"] = configuredOrigin;
  return headers;
}

export function jsonResponse(
  request: Request,
  payload: unknown,
  status = 200,
): Response {
  const headers = corsHeaders(request.headers.get("origin"));
  headers["Content-Type"] = "application/json; charset=utf-8";
  return new Response(JSON.stringify(payload), { status, headers });
}

export function preflightResponse(request: Request): Response {
  return new Response(null, {
    status: 204,
    headers: corsHeaders(request.headers.get("origin")),
  });
}

export function redirectResponse(request: Request, location: string): Response {
  return new Response(null, {
    status: 302,
    headers: { ...corsHeaders(request.headers.get("origin")), Location: location },
  });
}
