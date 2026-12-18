const { createClient } = window.supabase;
const db = createClient(window.FTE_CONFIG.url, window.FTE_CONFIG.key);

const $ = (id) => document.getElementById(id);

function show(el, text, kind) {
  el.hidden = false;
  el.className = kind;
  el.textContent = text;
}

function fecha(value) {
  if (!value) return "[FECHA]";
  const parts = String(value).slice(0, 10).split("-");
  if (parts.length !== 3) return value;
  const months = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const month = months[Number(parts[1]) - 1] || parts[1];
  return `${Number(parts[2])} ${month} ${parts[0]}`;
}

document.querySelector(".menu-btn").addEventListener("click", () => {
  document.querySelector(".nav-links").classList.toggle("open");
});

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

async function loadEdition() {
  const { data, error } = await db
    .from("editions")
    .select("id, nombre, anio, fecha_inicio, fecha_fin, ubicacion, estado, convocatoria_abierta, es_actual")
    .order("anio", { ascending: false });

  if (error) {
    show($("edition-status"), error.message, "err");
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
  const grid = $("dias-feria");
  const fechasBase = ["19 mar 2027", "20 mar 2027", "21 mar 2027"];
  grid.replaceChildren();
  for (let numero = 1; numero <= 3; numero += 1) {
    const day = rows.find((item) => item.numero === numero);
    const card = document.createElement("article");
    card.className = "card";
    const title = document.createElement("h3");
    title.textContent = day?.titulo || `Día ${numero}`;
    const when = document.createElement("p");
    when.className = "eyebrow";
    when.textContent = day?.fecha || fechasBase[numero - 1];
    const body = document.createElement("p");
    body.className = "muted";
    body.textContent = day?.resumen || "El resumen de esta jornada se publica al terminar el día.";
    card.append(title, when, body);
    grid.appendChild(card);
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

async function loadCategories() {
  const select = $("categoria");
  const { data, error } = await db
    .from("categories")
    .select("id, nombre, orden")
    .eq("activa", true)
    .order("orden");

  if (error) {
    show($("form-status"), error.message, "err");
    return;
  }

  data.forEach((item) => {
    const option = document.createElement("option");
    option.value = item.id;
    option.textContent = item.nombre;
    select.appendChild(option);
  });
}

$("pre-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const status = $("form-status");
  const button = form.querySelector("button[type=submit]");
  button.disabled = true;
  status.hidden = true;

  const payload = {
    p_nombre: form.nombre.value,
    p_negocio: form.negocio.value,
    p_telefono: form.telefono.value,
    p_redes_sociales: form.redes.value,
    p_usuario: form.usuario.value,
    p_categoria_id: form.categoria.value,
    p_acepto_privacidad: form.privacidad.checked
  };

  const { data, error } = await db.rpc("submit_exhibitor_application", payload);
  button.disabled = false;

  if (error) {
    show(status, error.message, "err");
    return;
  }

  form.hidden = true;
  $("comprobante").hidden = false;
  $("folio").textContent = data.folio;
  $("comprobante-edicion").textContent = data.edicion;
  $("comprobante-estado").textContent = data.estado;
  $("comprobante-fecha").textContent = new Date(data.fecha_solicitud).toLocaleString("es-MX");
  const aviso = "Hola, ya me registré. Danos por favor tus datos y nosotros te metemos al grupo, o te damos más informes.";
  const numero = String(window.FTE_WHATSAPP || window.FTE_CONFIG.whatsapp || "").replace(/\D/g, "");
  $("whatsapp-registro").href = `https://wa.me/${numero}?text=${encodeURIComponent(aviso)}`;
});

async function loadWhatsapp() {
  const { data } = await db.from("site_content").select("contenido").eq("clave", "contacto_telefono").maybeSingle();
  const digits = String(data?.contenido || "").replace(/\D/g, "");
  if (digits.length >= 10) window.FTE_WHATSAPP = digits;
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

loadEdition();
loadCategories();
loadWhatsapp();
