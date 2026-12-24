const { createClient } = window.supabase;
const db = createClient(window.FTE_CONFIG.url, window.FTE_CONFIG.key);

const $ = (id) => document.getElementById(id);

function show(el, text, kind) {
  el.hidden = false;
  el.className = kind;
  el.textContent = text;
}

function partesFecha(value) {
  const parts = String(value || "").slice(0, 10).split("-");
  if (parts.length !== 3) return null;
  return { year: parts[0], month: Number(parts[1]), day: Number(parts[2]) };
}

function fecha(value) {
  if (!value) return "[FECHA]";
  const parts = partesFecha(value);
  if (!parts) return value;
  const months = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const month = months[parts.month - 1] || parts.month;
  return `${parts.day} ${month} ${parts.year}`;
}

function fechaLarga(value) {
  const parts = partesFecha(value);
  if (!parts) return "";
  const months = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  return `${parts.day} de ${months[parts.month - 1]} de ${parts.year}`;
}

function fechaCorta(value) {
  const parts = partesFecha(value);
  if (!parts) return "";
  const months = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
  return `${parts.day} de ${months[parts.month - 1]}`;
}

const menuBtn = document.querySelector(".menu-btn");
const navLinks = document.querySelector(".nav-links");

function setMenu(open) {
  if (!menuBtn || !navLinks) return;
  navLinks.classList.toggle("open", open);
  menuBtn.setAttribute("aria-expanded", String(open));
  menuBtn.setAttribute("aria-label", open ? "Cerrar menú" : "Abrir menú");
  menuBtn.textContent = open ? "×" : "☰";
}

if (menuBtn && navLinks) {
  menuBtn.addEventListener("click", () => {
    setMenu(!navLinks.classList.contains("open"));
  });
  navLinks.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", () => setMenu(false));
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") setMenu(false);
  });
  window.addEventListener("resize", () => {
    if (window.innerWidth > 1219) setMenu(false);
  });
}

const siteNav = document.getElementById("site-nav");
if (siteNav) {
  const syncNav = () => siteNav.classList.toggle("is-solid", window.scrollY > 24);
  syncNav();
  window.addEventListener("scroll", syncNav, { passive: true });
}

function setConvocatoria(activa) {
  ["pre-registro", "fechas"].forEach((id) => {
    const section = $(id);
    if (!section) return;
    section.classList.toggle("convocatoria-activa", activa);
    section.classList.toggle("convocatoria-sin-actividad", !activa);
  });

  const aviso = $("aviso-convocatoria");
  if (aviso) {
    aviso.hidden = false;
    aviso.textContent = activa
      ? "Convocatoria activa. Ya puedes enviar tu pre-registro."
      : "Convocatoria sin actividad. Cuando se active, podrás enviar tu pre-registro aquí.";
  }

  const formBtn = $("pre-form")?.querySelector("button[type=submit]");
  if (formBtn) formBtn.disabled = !activa;

  const tag = $("estatus-convocatoria-tag");
  const texto = $("estatus-convocatoria-texto");
  if (tag) tag.textContent = activa ? "Activa" : "En espera";
  if (texto) {
    texto.textContent = activa
      ? "La convocatoria 2027 está activa. Ya puedes enviar tu pre-registro."
      : "La convocatoria 2027 está en espera. Cuando se active, el pre-registro quedará abierto.";
  }

  const fechasBtn = $("fechas-registro-btn");
  if (fechasBtn) {
    fechasBtn.setAttribute("aria-disabled", "false");
    fechasBtn.removeAttribute("tabindex");
  }
}

function avisoServicio(texto) {
  setConvocatoria(false);
  const aviso = $("aviso-convocatoria");
  const estado = $("estatus-convocatoria-texto");
  if (aviso) {
    aviso.hidden = false;
    aviso.textContent = texto;
  }
  if (estado) estado.textContent = texto;
  show($("form-status"), texto, "err");
}

async function loadEdition() {
  let data;
  let error;
  try {
    ({ data, error } = await db
      .from("editions")
      .select("id, nombre, anio, fecha_inicio, fecha_fin, ubicacion, estado, convocatoria_abierta, es_actual")
      .order("anio", { ascending: false }));
  } catch (err) {
    error = err;
  }

  if (error) {
    avisoServicio("No se pudo conectar con el registro. Si el servicio está en pausa, hay que reanudarlo antes de abrir la convocatoria.");
    return null;
  }

  const actual = data.find((item) => item.es_actual) || data.find((item) => item.anio === 2027) || null;

  if (actual) {
    $("fecha-inicio").textContent = fecha(actual.fecha_inicio);
    $("fecha-fin").textContent = fecha(actual.fecha_fin);
    $("sede").textContent = actual.ubicacion || "[SEDE]";
    $("edicion-nombre").textContent = actual.nombre;
    setConvocatoria(actual.convocatoria_abierta === true);
  } else {
    setConvocatoria(false);
  }

  if (actual) loadDays(actual.id);
  return actual;
}

function renderDays(rows) {
  const fechas = [];
  for (let numero = 1; numero <= 3; numero += 1) {
    const panel = document.getElementById(`dias-panel-${numero}`);
    if (!panel) continue;
    const day = rows.find((item) => item.numero === numero);
    const title = panel.querySelector("[data-dia-titulo]");
    const resumen = panel.querySelector("[data-dia-resumen]");
    const fechaEl = panel.querySelector(".dias-fecha");
    if (title) title.textContent = day?.titulo || `Día ${numero}`;
    if (fechaEl && day?.fecha) fechaEl.textContent = fechaLarga(day.fecha);
    if (day?.fecha) fechas[numero - 1] = day.fecha;
    if (resumen) {
      const texto = day?.resumen && String(day.resumen).trim();
      resumen.textContent = texto || "Contenido próximamente.";
    }
  }

  if (fechas.filter(Boolean).length === 3) {
    const lead = document.querySelector("#dias .section-lead");
    const inicio = partesFecha(fechas[0]);
    const fin = partesFecha(fechas[2]);
    if (lead && inicio && fin && inicio.month === fin.month && inicio.year === fin.year) {
      const months = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
      lead.textContent = `${inicio.day}, ${partesFecha(fechas[1]).day} y ${fin.day} de ${months[inicio.month - 1]} de ${inicio.year}. Elige un día para ver su resumen y su galería.`;
    }
    document.querySelectorAll(".footer-hours li span").forEach((span, index) => {
      if (fechas[index]) span.textContent = fechaCorta(fechas[index]);
    });
  }
}

async function loadDays(editionId) {
  const { data, error } = await db
    .from("edition_days")
    .select("numero, fecha, titulo, resumen")
    .eq("edition_id", editionId)
    .order("numero");

  renderDays(error ? [] : data);
}

function esModalidadOtro() {
  const select = $("categoria");
  const option = select?.selectedOptions?.[0];
  return Boolean(option && /^otros\b/i.test(option.textContent.trim()));
}

function syncOtroCampo() {
  const campo = $("otro-modalidad");
  const input = campo?.querySelector("input");
  if (!campo || !input) return;
  const activo = esModalidadOtro();
  campo.hidden = !activo;
  input.required = activo;
  input.minLength = activo ? 3 : 0;
  if (!activo) input.value = "";
}

async function loadCategories() {
  const select = $("categoria");
  let data;
  let error;
  try {
    ({ data, error } = await db
      .from("categories")
      .select("id, nombre, orden")
      .eq("activa", true)
      .order("orden"));
  } catch (err) {
    error = err;
  }

  if (error) {
    show($("form-status"), "No se pudieron cargar las modalidades. Revisa la conexión e inténtalo de nuevo.", "err");
    return;
  }

  data.forEach((item) => {
    const option = document.createElement("option");
    option.value = item.id;
    option.textContent = item.nombre;
    select.appendChild(option);
  });
  syncOtroCampo();
}

$("categoria")?.addEventListener("change", syncOtroCampo);

const WHATSAPP_PLACEHOLDER = "5210000000000";
let enviandoRegistro = false;

function soloDigitos(value) {
  return String(value || "").replace(/\D/g, "");
}

function whatsappOficial() {
  const desdeContenido = soloDigitos(window.FTE_WHATSAPP);
  const desdeConfig = soloDigitos(window.FTE_CONFIG?.whatsapp);
  const numero = desdeContenido || desdeConfig;
  if (numero.length < 10 || numero === WHATSAPP_PLACEHOLDER || /^0+$/.test(numero)) return "";
  return numero;
}

function syncWhatsappComprobante() {
  const enlace = $("whatsapp-registro");
  const aviso = $("whatsapp-pendiente");
  if (!enlace || !aviso) return;
  const numero = whatsappOficial();
  if (!numero) {
    enlace.hidden = true;
    enlace.removeAttribute("href");
    aviso.hidden = false;
    return;
  }
  const texto = "Hola, ya me registré. Danos por favor tus datos y nosotros te metemos al grupo, o te damos más informes.";
  enlace.hidden = false;
  enlace.href = `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
  aviso.hidden = true;
}

function mensajeRegistro(error) {
  const raw = String(error?.message || error || "");
  if (/failed to fetch|networkerror|load failed|fetch/i.test(raw)) {
    return "No se pudo conectar con el registro. Revisa tu internet e inténtalo de nuevo.";
  }
  const limpio = raw.replace(/^[A-Z0-9_]+:\s*/, "").trim();
  return limpio || "No se pudo enviar el pre-registro. Inténtalo de nuevo.";
}

function convocatoriaActiva() {
  return $("pre-registro")?.classList.contains("convocatoria-activa") === true;
}

let turnstileWidget = null;

function sitekeyTurnstile() {
  const key = String(window.FTE_CONFIG?.turnstileSiteKey || "").trim();
  if (!key || key === "PENDIENTE_SITEKEY_TURNSTILE") return "";
  return key;
}

function renderTurnstile() {
  const box = $("turnstile");
  const key = sitekeyTurnstile();
  if (!box || !key || !window.turnstile || turnstileWidget !== null) return;
  turnstileWidget = window.turnstile.render(box, { sitekey: key, theme: "light" });
}

function tokenTurnstile() {
  if (turnstileWidget === null || !window.turnstile) return "";
  return String(window.turnstile.getResponse(turnstileWidget) || "");
}

function reiniciarTurnstile() {
  if (turnstileWidget !== null && window.turnstile) window.turnstile.reset(turnstileWidget);
}

if (document.readyState === "loading") {
  document.addEventListener("DOMContentLoaded", renderTurnstile);
} else {
  renderTurnstile();
}
window.addEventListener("load", renderTurnstile);

$("pre-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  if (enviandoRegistro) return;

  const form = event.currentTarget;
  const status = $("form-status");
  const button = form.querySelector("button[type=submit]");
  enviandoRegistro = true;
  button.disabled = true;
  status.hidden = true;

  const telefono = soloDigitos(form.telefono.value);
  if (telefono.length !== 10) {
    show(status, "El teléfono debe tener exactamente 10 dígitos.", "err");
    form.telefono.focus();
    enviandoRegistro = false;
    button.disabled = !convocatoriaActiva();
    return;
  }

  if (esModalidadOtro() && form.otro.value.trim().length < 3) {
    show(status, "Escribe cuál es tu modalidad.", "err");
    form.otro.focus();
    enviandoRegistro = false;
    button.disabled = !convocatoriaActiva();
    return;
  }

  if (!sitekeyTurnstile()) {
    show(status, "El captcha todavía no está configurado.", "err");
    enviandoRegistro = false;
    button.disabled = !convocatoriaActiva();
    return;
  }

  const token = tokenTurnstile();
  if (!token) {
    show(status, "Confirma que no eres un robot.", "err");
    enviandoRegistro = false;
    button.disabled = !convocatoriaActiva();
    return;
  }

  const payload = {
    p_nombre: form.nombre.value,
    p_negocio: form.negocio.value,
    p_telefono: telefono,
    p_redes_sociales: form.redes.value,
    p_categoria_id: form.categoria.value,
    p_acepto_privacidad: form.privacidad.checked,
    p_observaciones: esModalidadOtro() ? form.otro.value.trim() : null,
    turnstile_token: token
  };

  try {
    const response = await fetch(`${window.FTE_CONFIG.url}/functions/v1/submit-application`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: window.FTE_CONFIG.key,
        Authorization: `Bearer ${window.FTE_CONFIG.key}`
      },
      body: JSON.stringify(payload)
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) throw new Error(data?.error || "No se pudo enviar el pre-registro. Inténtalo de nuevo.");
    if (!data?.folio) throw new Error("No se recibió el folio. Inténtalo de nuevo.");

    form.hidden = true;
    $("comprobante").hidden = false;
    $("folio").textContent = data.folio;
    $("comprobante-edicion").textContent = data.edicion;
    $("comprobante-estado").textContent = data.estado;
    $("comprobante-fecha").textContent = new Date(data.fecha_solicitud).toLocaleString("es-MX");
    syncWhatsappComprobante();
  } catch (error) {
    reiniciarTurnstile();
    show(status, mensajeRegistro(error), "err");
  } finally {
    enviandoRegistro = false;
    button.disabled = !convocatoriaActiva();
  }
});

async function loadWhatsapp() {
  try {
    const { data } = await db.from("site_content").select("contenido").eq("clave", "contacto_telefono").maybeSingle();
    const digits = soloDigitos(data?.contenido);
    if (digits.length >= 10 && digits !== WHATSAPP_PLACEHOLDER) window.FTE_WHATSAPP = digits;
  } catch (error) {
    window.FTE_WHATSAPP = "";
  }
  syncWhatsappComprobante();
}

(function setupInauguracionVideo() {
  const video = document.getElementById("inauguracion-video");
  const audioBtn = document.getElementById("inauguracion-audio");
  if (!video || !audioBtn) return;

  const label = audioBtn.querySelector(".inauguracion-audio-label");

  const syncAudioUi = () => {
    const sounding = !video.muted;
    audioBtn.setAttribute("aria-pressed", sounding ? "true" : "false");
    if (label) label.textContent = sounding ? "Sonido" : "Audio";
  };

  const tryPlay = (withSound) => {
    video.muted = !withSound;
    return video.play().then(syncAudioUi).catch(() => {
      video.muted = true;
      video.play().catch(() => {});
      syncAudioUi();
    });
  };

  audioBtn.addEventListener("click", () => {
    video.muted = !video.muted;
    if (!video.muted) video.play().catch(() => {});
    syncAudioUi();
  });

  if (video.readyState >= 2) tryPlay(true);
  else video.addEventListener("loadeddata", () => tryPlay(true), { once: true });
  syncAudioUi();
})();

(function applyFeriaLineart() {
  const source = document.querySelector("#dias .dias-lineart");
  if (!source) return;
  ["inauguracion", "como-funciona", "ubicacion", "fechas"].forEach((id) => {
    const section = document.getElementById(id);
    if (!section || section.querySelector(".dias-lineart")) return;
    const art = source.cloneNode(true);
    const bubbles = section.querySelector(".inauguracion-bubbles");
    if (bubbles) bubbles.after(art);
    else section.insertBefore(art, section.firstChild);
  });
  const lightSections = [
    document.getElementById("que-es"),
    document.getElementById("esencia"),
    document.getElementById("participantes"),
    document.getElementById("pre-registro"),
    document.getElementById("asistencia")
  ];
  lightSections.forEach((section) => {
    if (!section || section.querySelector(".dias-lineart")) return;
    const art = source.cloneNode(true);
    art.classList.add("dias-lineart-light");
    section.insertBefore(art, section.firstChild);
  });
})();

(function setupDiasTabs() {
  const root = document.querySelector("[data-dias-tabs]");
  if (!root) return;
  const tabs = [...root.querySelectorAll('[role="tab"]')];
  const panels = tabs.map((tab) => document.getElementById(tab.getAttribute("aria-controls")));

  const select = (index, focus) => {
    tabs.forEach((tab, current) => {
      const active = current === index;
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      if (panels[current]) panels[current].hidden = !active;
    });
    if (focus) tabs[index].focus();
  };

  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => select(index));
    tab.addEventListener("keydown", (event) => {
      const last = tabs.length - 1;
      const next = {
        ArrowRight: index === last ? 0 : index + 1,
        ArrowLeft: index === 0 ? last : index - 1,
        Home: 0,
        End: last
      }[event.key];
      if (next === undefined) return;
      event.preventDefault();
      select(next, true);
    });
  });
})();

(function setupFechasPoster() {
  const poster = document.getElementById("fechas-poster");
  const pauseBtn = document.getElementById("poster-motion");
  if (!poster) return;

  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let paused = false;
  let visible = false;
  let watching = false;

  const sync = () => {
    const reduce = motionQuery.matches;
    poster.classList.toggle("is-live", !reduce && visible && !paused);
    poster.classList.toggle("is-paused", !reduce && paused);
    if (!pauseBtn) return;
    pauseBtn.hidden = reduce;
    if (!reduce) pauseBtn.textContent = paused ? "Reanudar animación" : "Pausar animación";
  };

  const observer = new IntersectionObserver((entries) => {
    visible = Boolean(entries[0]?.isIntersecting);
    sync();
  }, { threshold: 0.25 });

  const watch = () => {
    if (motionQuery.matches) {
      paused = false;
      visible = false;
      if (watching) observer.disconnect();
      watching = false;
      poster.classList.remove("is-live", "is-paused");
      sync();
      return;
    }
    if (!watching) {
      watching = true;
      observer.observe(poster);
    }
    sync();
  };

  pauseBtn?.addEventListener("click", () => {
    if (motionQuery.matches) return;
    paused = !paused;
    sync();
  });

  motionQuery.addEventListener("change", watch);
  watch();
})();

loadEdition();
loadCategories();
loadWhatsapp();
