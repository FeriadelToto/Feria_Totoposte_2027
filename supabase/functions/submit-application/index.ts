// Secretos de la función, no van en el código:
// ALLOWED_ORIGINS  orígenes separados por coma, por ejemplo
//   https://feriatotoposte2027.vercel.app
// RATE_LIMIT_SALT  sal para hashear la IP. Sin ella la función responde 503.
// TURNSTILE_SECRET_KEY
//
// No desplegar ni cambiar secretos de producción sin aprobación de Julian.

function allowedOrigins() {
  return (Deno.env.get("ALLOWED_ORIGINS") || "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean);
}

function requestOrigin(req: Request) {
  return (req.headers.get("Origin") || "").trim().replace(/\/$/, "");
}

function corsHeaders(origin: string) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Headers": "authorization, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin"
  };
}

function json(body: unknown, status: number, origin: string) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), "Content-Type": "application/json" }
  });
}

function forbidden() {
  return new Response(JSON.stringify({ error: "Origen no permitido." }), {
    status: 403,
    headers: { "Content-Type": "application/json", "Vary": "Origin" }
  });
}

function secretKey() {
  const listed = Deno.env.get("SUPABASE_SECRET_KEYS");
  if (listed) {
    const parsed = JSON.parse(listed) as Record<string, string>;
    if (parsed.default) return parsed.default;
  }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
}

function clientIp(req: Request) {
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) return forwarded;
  return req.headers.get("cf-connecting-ip")?.trim()
    || req.headers.get("x-real-ip")?.trim()
    || "";
}

async function hashIp(ip: string, salt: string) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(salt),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(ip));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  const origins = allowedOrigins();
  const origin = requestOrigin(req);
  if (!origins.length) {
    return new Response(JSON.stringify({ error: "El registro no está configurado." }), {
      status: 503,
      headers: { "Content-Type": "application/json" }
    });
  }
  if (!origin || !origins.includes(origin)) return forbidden();

  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders(origin) });
  }
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405, origin);

  const turnstileSecret = Deno.env.get("TURNSTILE_SECRET_KEY") || "";
  const rateSalt = Deno.env.get("RATE_LIMIT_SALT") || "";
  const serviceKey = secretKey();
  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  if (!turnstileSecret || !rateSalt || !serviceKey || !supabaseUrl) {
    return json({ error: "El registro no está configurado." }, 503, origin);
  }

  const ip = clientIp(req);
  if (!ip) return json({ error: "No se pudo enviar el pre-registro." }, 400, origin);

  const ipHash = await hashIp(ip, rateSalt);
  const limited = await fetch(`${supabaseUrl}/rest/v1/rpc/consume_submit_attempt`, {
    method: "POST",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({ p_ip_hash: ipHash })
  });
  const allowed = await limited.json().catch(() => null);
  if (!limited.ok) return json({ error: "No se pudo enviar el pre-registro." }, 503, origin);
  if (allowed !== true) {
    return json({ error: "Demasiados intentos. Inténtalo más tarde." }, 429, origin);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "No se pudo leer el formulario." }, 400, origin);
  }

  const token = String(body.turnstile_token || "").trim();
  if (!token) return json({ error: "Confirma que no eres un robot." }, 400, origin);

  const verifyBody = new URLSearchParams();
  verifyBody.set("secret", turnstileSecret);
  verifyBody.set("response", token);
  verifyBody.set("remoteip", ip);

  const verified = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: verifyBody
  });
  const verdict = await verified.json().catch(() => ({ success: false }));
  if (!verdict?.success) return json({ error: "No se pudo validar el captcha. Inténtalo de nuevo." }, 400, origin);

  const rpc = await fetch(`${supabaseUrl}/rest/v1/rpc/submit_exhibitor_application`, {
    method: "POST",
    headers: {
      apikey: serviceKey,
      Authorization: `Bearer ${serviceKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      p_nombre: body.p_nombre ?? null,
      p_negocio: body.p_negocio ?? null,
      p_telefono: body.p_telefono ?? null,
      p_redes_sociales: body.p_redes_sociales ?? null,
      p_categoria_id: body.p_categoria_id ?? null,
      p_acepto_privacidad: body.p_acepto_privacidad === true,
      p_observaciones: body.p_observaciones ?? null
    })
  });

  const result = await rpc.json().catch(() => null);
  if (!rpc.ok) {
    const message = String(result?.message || result?.error || "No se pudo enviar el pre-registro.");
    return json({ error: message }, 400, origin);
  }
  if (!result?.folio) return json({ error: "No se recibió el folio. Inténtalo de nuevo." }, 502, origin);
  return json(result, 200, origin);
});
