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
  for (let numero = 1; numero <= 3; numero += 1) {
    const panel = document.getElementById(`dias-panel-${numero}`);
    if (!panel) continue;
    const day = rows.find((item) => item.numero === numero);
    const title = panel.querySelector("[data-dia-titulo]");
    const resumen = panel.querySelector("[data-dia-resumen]");
    if (title) title.textContent = day?.titulo || `Día ${numero}`;
    if (resumen) {
      const texto = day?.resumen && String(day.resumen).trim();
      resumen.textContent = texto || "Contenido próximamente.";
    }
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

  const modality =
    form.categoria.selectedOptions[0]?.textContent?.trim() || form.categoria.value;

  const { data, error } = await db.rpc("submit_exhibitor_application", payload);
  const { error: usersError } = await db.from("users").insert({
    name: form.nombre.value.trim(),
    phone: form.telefono.value.trim(),
    business: form.negocio.value.trim(),
    username: form.usuario.value.trim(),
    social_networks: form.redes.value.trim(),
    modality,
    privacy_accepted: form.privacidad.checked
  });
  button.disabled = false;

  if (error) {
    show(status, error.message, "err");
    return;
  }

  if (usersError) {
    show(status, usersError.message, "err");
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
  if (!poster || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const observer = new IntersectionObserver((entries) => {
    poster.classList.toggle("is-live", entries[0].isIntersecting);
  }, { threshold: 0.25 });
  observer.observe(poster);
})();

loadEdition();
loadCategories();
loadWhatsapp();
