const { createClient } = window.supabase;
const db = createClient(window.FTE_CONFIG.url, window.FTE_CONFIG.key);

const $ = (id) => document.getElementById(id);

function show(el, text, kind) {
  el.hidden = false;
  el.className = kind;
  el.textContent = text;
}

function fecha(value) {
  return value || "[FECHA]";
}

document.querySelector(".menu-btn").addEventListener("click", () => {
  document.querySelector(".nav-links").classList.toggle("open");
});

async function loadEdition() {
  const { data, error } = await db
    .from("editions")
    .select("id, nombre, anio, fecha_inicio, fecha_fin, ubicacion, estado, convocatoria_abierta, es_actual")
    .order("anio", { ascending: false });

  if (error) {
    show($("edition-status"), error.message, "err");
    return null;
  }

  const actual = data.find((item) => item.es_actual) || null;
  const archivo = data.find((item) => item.anio === 2026) || null;

  if (actual) {
    $("fecha-inicio").textContent = fecha(actual.fecha_inicio);
    $("fecha-fin").textContent = fecha(actual.fecha_fin);
    $("sede").textContent = actual.ubicacion || "[SEDE]";
    $("edicion-nombre").textContent = actual.nombre;
    const abierta = actual.convocatoria_abierta === true;
    $("aviso-convocatoria").hidden = abierta;
    $("pre-form").querySelector("button[type=submit]").disabled = !abierta;
  }

  if (archivo) {
    $("archivo-fechas").textContent = `${fecha(archivo.fecha_inicio)} – ${fecha(archivo.fecha_fin)}`;
    $("archivo-sede").textContent = archivo.ubicacion || "[SEDE]";
    $("archivo-estado").textContent = "Convocatoria cerrada";
  }

  return actual;
}

async function loadCategories() {
  const select = $("categoria");
  const grid = $("categorias");
  const { data, error } = await db
    .from("categories")
    .select("id, nombre, descripcion, orden")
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

    const card = document.createElement("article");
    card.className = "card";
    card.innerHTML = `<div class="icon">${item.orden}</div><h3></h3><p class="muted"></p>`;
    card.querySelector("h3").textContent = item.nombre;
    card.querySelector("p").textContent = item.descripcion || "[TEXTO]";
    grid.appendChild(card);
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
    p_correo: form.correo.value,
    p_municipio: form.municipio.value,
    p_categoria_id: form.categoria.value,
    p_descripcion_producto: form.descripcion.value,
    p_redes_sociales: form.redes.value || null,
    p_observaciones: form.observaciones.value || null,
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
});

loadEdition();
loadCategories();
