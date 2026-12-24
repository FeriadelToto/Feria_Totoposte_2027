const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS"
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" }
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

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Método no permitido." }, 405);

  const turnstileSecret = Deno.env.get("TURNSTILE_SECRET_KEY") || "";
  const serviceKey = secretKey();
  const supabaseUrl = Deno.env.get("SUPABASE_URL") || "";
  if (!turnstileSecret || !serviceKey || !supabaseUrl) {
    return json({ error: "El registro no está configurado." }, 503);
  }

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return json({ error: "No se pudo leer el formulario." }, 400);
  }

  const token = String(body.turnstile_token || "").trim();
  if (!token) return json({ error: "Confirma que no eres un robot." }, 400);

  const verifyBody = new URLSearchParams();
  verifyBody.set("secret", turnstileSecret);
  verifyBody.set("response", token);
  const forwarded = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  if (forwarded) verifyBody.set("remoteip", forwarded);

  const verified = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: verifyBody
  });
  const verdict = await verified.json().catch(() => ({ success: false }));
  if (!verdict?.success) return json({ error: "No se pudo validar el captcha. Inténtalo de nuevo." }, 400);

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
    return json({ error: message }, 400);
  }
  if (!result?.folio) return json({ error: "No se recibió el folio. Inténtalo de nuevo." }, 502);
  return json(result);
});
