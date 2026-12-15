// Panel de la Matriz de Redes. Sin dependencias. Lee /datos.json (lo genera redes.py desde GitHub),
// /crecimiento/*.json y, con la contraseña, /api/estado (piezas, notas, inspiración, encargos y conexiones).
const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const ZONA = "America/Mexico_City";
const REDES = { x: "X", linkedin: "LinkedIn", instagram: "Instagram", tiktok: "TikTok", "instagram-historias": "Historias" };
const ESPACIOS = { personal: "Personal", milla: "MILLA", castorena: "Castorena", pan: "PAN" };
const API_PUBLICA = ["x", "linkedin"];
const S = { datos: null, crecer: null, recursos: null, estado: null, editor: false, configurado: false, falta2fa: false, segundo_factor: false };

const fmt = (iso, o = { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) =>
  iso ? new Intl.DateTimeFormat("es-MX", { timeZone: ZONA, ...o }).format(new Date(iso)) : "sin fecha";
const hora = (iso) => fmt(iso, { hour: "numeric", minute: "2-digit", hour12: true });
const diaLargo = (iso) => fmt(iso, { weekday: "long", day: "numeric", month: "long" });
const diaClave = (iso) => new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(new Date(iso));
const hoyMX = () => diaClave(new Date().toISOString());
const mayus = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const chipRed = (r) => `<span class="chip ${esc(r)}">${esc(REDES[r] || r)}</span>`;
const ESTADO_CHIP = { publicada: "ok", aprobada: "ok", programada: "ok", "programada en la red": "ok", fallo: "malo", "lista para aprobar": "aviso", publicando: "aviso" };
const chipEstado = (e) => `<span class="chip ${ESTADO_CHIP[e] ?? ""}">${esc(e)}</span>`;
const seguro = (u) => { try { const x = new URL(u); return x.protocol === "https:" ? x.href : ""; } catch { return ""; } };
const HOSTS_MEDIA = ["drive.google.com", "lh3.googleusercontent.com", "pbs.twimg.com", "media.licdn.com"];
const mediaPermitida = (u) => { try { return HOSTS_MEDIA.includes(new URL(u).hostname); } catch { return false; } };

const tam = (b) => b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`;
const archivoDe = (id) => (S.estado?.archivos || []).find((a) => a.id === id);
const srcArchivo = (a) => `/api/archivo/${a.id}`;
// Vista de un archivo del panel (imagen, video o PDF), con descarga y, si se puede, «Quitar».
function miniArchivo(a, quitar = false) {
  if (!a) return "";
  const v = a.estado !== "listo" ? `<div class="arch-vacio">subiendo… ${a.recibidas}/${a.partes}</div>`
    : a.clase === "video" ? `<video src="${srcArchivo(a)}#t=0.1" muted playsinline preload="metadata" controls></video>`
    : a.clase === "pdf" ? `<div class="arch-vacio">PDF</div>` : `<img src="${srcArchivo(a)}" alt="" loading="lazy">`;
  return `<div class="arch">${v}<div class="arch-pie"><span class="chico">${esc(a.nombre)} · ${tam(a.bytes)}${a.duracion ? ` · ${Math.round(a.duracion)} s` : ""}</span>
    <span class="fila">${a.estado === "listo" ? `<a class="mini" href="${srcArchivo(a)}?descargar=1">Descargar</a>` : ""}${quitar ? `<button type="button" class="mini" data-quitar="${a.id}">Quitar</button>` : ""}</span></div></div>`;
}
// Copia al portapapeles; si el navegador no deja o no contesta en 1.5 s, usa el método viejo y, si tampoco, lo dice.
async function copiar(texto, listo) {
  try { await Promise.race([navigator.clipboard.writeText(texto), new Promise((_, no) => setTimeout(no, 1500))]); return aviso(listo); } catch {}
  const t = document.createElement("textarea"); t.value = texto; t.setAttribute("readonly", ""); t.style.position = "fixed"; t.style.opacity = "0";
  document.body.appendChild(t); t.select(); let ok = false; try { ok = document.execCommand("copy"); } catch {} t.remove();
  aviso(ok ? listo : "No pude copiar. Selecciónalo y cópialo a mano.");
}
function aviso(t) { const a = $("#aviso"); a.textContent = t; a.classList.add("ver"); clearTimeout(aviso.t); aviso.t = setTimeout(() => a.classList.remove("ver"), 3400); }
async function api(ruta, cuerpo) {
  const r = await fetch(ruta, cuerpo === undefined ? { credentials: "same-origin" } :
    { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
  const j = await r.json().catch(() => ({ error: `Respuesta inválida (${r.status})` }));
  if (!r.ok) { const e = new Error(j.error || `Error ${r.status}`); e.datos = j; throw e; }
  return j;
}
async function cargar(soloEstado = false) {
  const leer = (u) => fetch(u, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
  if (!soloEstado) [S.datos, S.crecer, S.recursos] = await Promise.all([leer("datos.json"), leer("crecimiento/redes.json"), leer("crecimiento/recursos.json")]);
  try { const s = await api("/api/sesion"); S.editor = s.editor; S.configurado = s.configurado; S.falta2fa = s.falta2fa; S.segundo_factor = s.segundo_factor; } catch { S.editor = false; S.falta2fa = false; }
  if (S.editor) { try { S.estado = await api("/api/estado"); } catch (e) { aviso(e.message); } } else S.estado = null;
  $("#sesion").textContent = S.editor || S.falta2fa ? "Salir" : "Entrar";
}

// ---------------------------------------------------------------- reglas de texto (las mismas del Worker)
const LEET = { 0: "o", 1: "i", 3: "e", 4: "a", 5: "s", 7: "t" };
const aplanar = (t) => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[0134579]/g, (d) => LEET[d] ?? d)
  .replace(/[^a-z0-9 ]+/g, " ").split(/\s+/).filter(Boolean).join(" ").replace(/\b(?:[a-z] ){1,}[a-z]\b/g, (m) => m.replace(/ /g, ""));
const IA = "(?:ia|inteligencia artificial|chatgpt|gpt|claude|gemini|deepseek|copilot|muse|un robot|una maquina)";
const HECHO = "(?:hizo|hecho|hecha|escrito|escrita|escribio|redacto|redactado|redactada|generado|generada|genero|creado|creada|armo|armado|armada|edito|editado|editada|produjo|producido|producida|diseno|disenado|disenada|monto|montado|montada)";
const RE_AUTORIA = [new RegExp(`\\b${HECHO}\\b(?: \\w+){0,3} (?:por|con|usando|desde|mediante)?(?: \\w+){0,1} ?${IA}\\b`), new RegExp(`\\b${HECHO} (?:una |la |el )?${IA}\\b`),
  new RegExp(`\\b(?:la |una |el )?${IA} (?:lo |la |me lo |me la |se )?(?:hizo|escribio|redacto|genero|creo|armo|edito|produjo|diseno|monto)\\b`), /\bnadie lo (?:edito|hizo|escribio)\b/, /\btexto de ia\b/];
const URL_RE = () => /https?:\/\/\S+|\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|mx|org|net|site|dev|io|ai)(?:\/\S*)?/gi;
function largoX(t) {
  let total = 0;
  const sin = String(t || "").normalize("NFC").replace(URL_RE(), () => { total += 23; return ""; });
  for (const ch of sin) { const o = ch.codePointAt(0); if ([0x200d, 0xfe0f, 0xfe0e].includes(o) || (o >= 0x1f3fb && o <= 0x1f3ff)) continue; total += o > 0x10ff && !(o >= 0x2000 && o <= 0x206f) ? 2 : 1; }
  return total;
}
const LIMITES = { x: 280, linkedin: 3000, instagram: 2200, tiktok: 2200 };
function revisar(texto, red) {
  const e = [], w = [], plano = ` ${aplanar(texto)} `;
  if (RE_AUTORIA.some((r) => r.test(aplanar(texto)))) e.push("Dice o insinúa que la pieza la hizo una IA.");
  if (/\b(castorena|indep)\b/.test(plano)) e.push("Nombra al despacho o a un cliente.");
  if (/(comenta|escribe|responde|pon) \S+ (y|para) (te|les) (mando|paso|envio|comparto)/.test(plano)) e.push("Anzuelo de interacción: las redes lo castigan.");
  const largo = red === "x" ? largoX(texto) : [...String(texto || "")].length;
  const max = red === "x" ? (S.estado?.limite_x || 280) : LIMITES[red];
  if (max && largo > max) e.push(`Pasa de ${max} caracteres.`);
  if (red === "x" && largo > 280 && max > 280) w.push("Post largo (X Premium): antes de «Mostrar más» se ven los primeros 280 caracteres.");
  if (red === "linkedin" && [...String(texto || "").split("\n")[0]].length > 140) w.push("La primera línea pasa de 140 caracteres (se corta antes de «ver más»).");
  if (red === "x" && /#\w/.test(texto)) w.push("En X los hashtags no suman.");
  return { e, w, largo };
}

// ---------------------------------------------------------------- vistas previas
const enlazar = (t) => esc(t).replace(URL_RE(), (u) => `<span class="lnk">${u}</span>`);
function media(m, archivos = []) {
  const arch = archivos.map(archivoDe).filter((a) => a && a.estado === "listo");
  if (arch.length) return `<div class="pv-media ${arch.length > 1 ? "pv-grid" : ""}">${arch.slice(0, 4).map((a) => a.clase === "video" ? `<video src="${srcArchivo(a)}#t=0.1" muted playsinline controls preload="metadata"></video>` : a.clase === "pdf" ? `<div class="arch-vacio">📄 ${esc(a.nombre)}</div>` : `<img src="${srcArchivo(a)}" alt="">`).join("")}${arch.length > 4 ? `<div class="arch-vacio">+${arch.length - 4}</div>` : ""}</div>`;
  if (!m) return "";
  if (!mediaPermitida(m)) return `<div class="pv-media">Archivo: ${esc(m)}</div>`;
  if (/\.(mp4|mov|webm)(\?|$)/i.test(m)) return `<div class="pv-media"><video src="${esc(m)}" muted playsinline controls></video></div>`;
  return `<div class="pv-media"><img src="${esc(m)}" alt=""></div>`;
}
const previaX = (p, oscuro) => `<div class="pv-x ${oscuro ? "oscuro" : ""}"><div class="cab"><div class="av">EG</div><div style="min-width:0;flex:1">
  <div><span class="nom">Emiliano García Milla</span> <span class="usr">@emilianomilla_ · ${p.fecha ? fmt(p.fecha, { day: "numeric", month: "short" }) : "ahora"}</span></div>
  <div class="txt">${enlazar(p.texto)}</div>${media(p.media, p.archivos)}<div class="acc"><span>💬</span><span>🔁</span><span>♡</span><span>📊</span><span>🔖 ↗</span></div></div></div></div>`;
function previaLi(p) {
  const t = String(p.texto || ""), corto = t.length > 210 ? t.slice(0, 210).replace(/\s+\S*$/, "") : t;
  return `<div class="pv-li"><div class="cab"><div class="av">EG</div><div><div class="nom">Emiliano García Milla</div>
    <div class="tit">Abogado | Maestría en Alta Dirección (en curso) | IA + Derecho</div><div class="tit">Ahora · 🌐</div></div></div>
    <div class="txt" data-largo="${esc(t)}">${esc(corto)}${t.length > corto.length ? `<span class="mas">… más</span>` : ""}</div>${media(p.media, p.archivos)}
    <div class="reac"><span>👍 Recomendar</span><span>💬 Comentar</span><span>🔁 Compartir</span><span>✈️ Enviar</span></div></div>`;
}
function previaTel(p, red) {
  const ok = p.media && mediaPermitida(p.media), a = (p.archivos || []).map(archivoDe).find((x) => x && x.estado === "listo");
  const m = a ? (a.clase === "video" ? `<video src="${srcArchivo(a)}" muted playsinline loop controls preload="metadata"></video>` : a.clase === "pdf" ? "" : `<img src="${srcArchivo(a)}" alt="">`)
    : ok && /\.(mp4|mov|webm)(\?|$)/i.test(p.media) ? `<video src="${esc(p.media)}" muted playsinline loop autoplay></video>` : ok ? `<img src="${esc(p.media)}" alt="">` : "";
  return `<div class="telefono"><div class="pantalla">${m}<div class="pie"><b>${red === "tiktok" ? "@emilianomilla_" : "emilianomilla_"}</b>${esc(p.texto)}</div></div></div>`;
}
const previaHilo = (p) => (p.hilo || []).map((t) => `<div style="height:6px"></div>${previaX({ texto: t, fecha: p.fecha })}`).join("");
const previa = (p) => p.red === "x" ? `${previaX(p)}${previaHilo(p)}<div style="height:12px"></div>${previaX(p, true)}` : p.red === "linkedin" ? previaLi(p) : previaTel(p, p.red);

// ---------------------------------------------------------------- qué sigue con cada pieza (el «CRM»)
function siguiente(p) {
  if (p.pausada) return ["Tú: reanudar", "Emi"];
  switch (p.estado) {
    case "idea": return ["Preparar la pieza", p.skill || "skill"];
    case "en produccion": return ["Producir", p.productora || p.skill || "skill"];
    case "borrador": return ["Terminar el texto", p.creada_por === "claude" ? "Matriz" : "Emi"];
    case "lista para aprobar": return ["Tú: aprobar", "Emi"];
    case "programada": return [`Sale sola ${p.fecha ? hora(p.fecha) : ""}`.trim(), "Panel"];
    case "aprobada": return p.solo_app || !API_PUBLICA.includes(p.red) ? ["Tú: subir desde la app", "Emi"] : p.publicar_al_terminar ? ["Subiendo archivos; sale sola", "Panel"] : ["Tú: publicar o poner hora", "Emi"];
    case "publicando": return ["Saliendo…", "Panel"];
    case "fallo": return ["Tú: revisar el fallo", "Emi"];
    case "publicada": return ["Medir a las 48 h", "Panel"];
    case "programada en la red": return [`Programada en ${REDES[p.red] || p.red}${p.fecha ? " · " + hora(p.fecha) : ""}`, p.externa?.fuente || "skill"];
    default: return ["—", "—"];
  }
}
function filasProximas() {
  const piezas = (S.estado?.piezas || []).filter((p) => p.fecha && !["cancelada"].includes(p.estado) && (p.estado !== "publicada" || Date.parse(p.fecha) > Date.now() - 86400e3))
    .map((p) => ({ ...p, titulo: p.titulo || p.texto.slice(0, 60), origen: "pieza" }));
  const plan = (S.datos?.proximas || []).filter((i) => !(S.editor && i.en_panel)).filter((i) => !piezas.some((p) => p.red === i.red && diaClave(p.fecha) === diaClave(i.fecha))).map((i) => ({ ...i, origen: "plan" }));
  return [...piezas, ...plan].filter((x) => Date.parse(x.fecha) > Date.now() - 86400e3).sort((a, b) => a.fecha.localeCompare(b.fecha));
}
function tablaProximas(filas, max = 40) {
  if (!filas.length) return `<p class="tenue">Nada programado.</p>`;
  let dia = "", h = "";
  for (const f of filas.slice(0, max)) {
    const d = diaClave(f.fecha);
    if (d !== dia) { dia = d; h += `<tr class="grupo"><td colspan="5">${mayus(diaLargo(f.fecha))}${d === hoyMX() ? " · hoy" : ""}</td></tr>`; }
    const [paso, quien] = siguiente(f);
    const titulo = f.origen === "pieza" ? `<a href="#pieza/${f.id}">${esc(f.titulo)}</a>` : `${esc(f.titulo)} <span class="chip">plan</span>`;
    h += `<tr><td class="hora">${hora(f.fecha)}</td><td>${chipRed(f.red)}</td><td>${titulo}</td><td>${chipEstado(f.pausada ? "en pausa" : f.estado)}</td><td><span class="paso ${quien === "Emi" ? "tuyo" : ""}">${esc(paso)}</span></td></tr>`;
  }
  return `<div class="tabla"><table class="crm"><thead><tr><th>Hora</th><th>Red</th><th>Pieza</th><th>Estado</th><th>Siguiente paso</th></tr></thead><tbody>${h}</tbody></table></div>`;
}

// ---------------------------------------------------------------- lo que necesito de ti (priorizado, por sesión, con enlace)
const PRIO = { 1: "Alta", 2: "Media", 3: "Baja" };
function pendientes() {
  const L = [];
  for (const p of S.estado?.piezas || []) {
    const t = p.titulo || p.texto.slice(0, 50);
    if (p.estado === "lista para aprobar") L.push({ que: `Aprobar «${t}»`, prioridad: 1, sesion: p.red, donde: `#pieza/${p.id}` });
    if (p.propuesta && !["publicada", "cancelada", "publicando"].includes(p.estado)) L.push({ que: `Ver la imagen o video que propone la Matriz para «${t}»${p.fecha ? ` · sale ${fmt(p.fecha)}` : ""}`, prioridad: 1, sesion: p.red, donde: `#pieza/${p.id}` });
    if (p.estado === "aprobada" && (p.solo_app || !API_PUBLICA.includes(p.red))) L.push({ que: `Subir desde la app «${t}»${p.fecha ? ` · ${fmt(p.fecha)}` : ""} y marcar «Ya la publiqué»`, prioridad: 1, sesion: p.red, donde: `#pieza/${p.id}` });
    if (p.estado === "aprobada" && !p.solo_app && API_PUBLICA.includes(p.red) && !p.fecha && !p.publicar_al_terminar) L.push({ que: `Ponerle hora o publicar «${t}»`, prioridad: 1, sesion: p.red, donde: `#pieza/${p.id}` });
    if (p.estado === "fallo") L.push({ que: `Revisar el fallo de «${t}»`, prioridad: 1, sesion: p.red, donde: `#pieza/${p.id}` });
    if (p.pausada) L.push({ que: `«${t}» está en pausa`, prioridad: 2, sesion: p.red, donde: `#pieza/${p.id}` });
  }
  const c = S.estado?.conexiones;
  if (c && !c.x) L.push({ que: "Conectar X", prioridad: 2, sesion: "x", donde: "#ajustes" });
  if (c && c.x && !c.x_media) L.push({ que: "Reconectar X (un toque) para que el panel suba imágenes y videos", prioridad: (S.estado?.piezas || []).some((p) => p.red === "x" && (p.archivos || []).length && !["publicada", "cancelada"].includes(p.estado)) ? 1 : 2, sesion: "x", donde: "#ajustes" });
  const sinAnalizar = (S.estado?.inspiracion || []).filter((x) => !x.analisis).length;
  if (sinAnalizar && !S.estado?.llave_claude_auto) L.push({ que: `Crear la llave de Claude automático para que analice tu inspiración (${sinAnalizar} esperando)`, prioridad: 2, sesion: "ideas", donde: "#ajustes" });
  if (c && !c.linkedin) L.push({ que: "Conectar LinkedIn para publicar desde el panel", prioridad: 3, sesion: "linkedin", donde: "#ajustes" });
  const sinEsp = [...(S.estado?.notas || []), ...(S.estado?.inspiracion || [])].filter((n) => n.espacio_propuesto && !n.espacio).length;
  if (sinEsp) L.push({ que: `Confirmar el espacio de ${sinEsp} idea${sinEsp > 1 ? "s" : ""}`, prioridad: 3, sesion: "ideas", donde: "#ideas" });
  for (const q of S.datos?.pendientes_emi || []) {
    const o = typeof q === "string" ? { que: q, prioridad: 2, sesion: "general", donde: "" } : q;
    if (/^Aprobar:/.test(o.que) && S.editor) continue; // las aprobaciones reales salen de las piezas
    L.push(o);
  }
  return L.sort((a, b) => a.prioridad - b.prioridad || String(a.sesion).localeCompare(b.sesion));
}
function listaPendientes() {
  const L = pendientes();
  if (!L.length) return `<p class="tenue">Nada pendiente.</p>`;
  let h = "", prio = 0;
  for (const p of L) {
    if (p.prioridad !== prio) { prio = p.prioridad; h += `<li class="cabeza p${prio}">${PRIO[prio] || "Media"}</li>`; }
    const ir = p.donde ? (p.donde.startsWith("#") ? `<a class="ir" href="${esc(p.donde)}">Ir →</a>` : `<a class="ir" href="${esc(seguro(p.donde))}" target="_blank" rel="noopener">Abrir ↗</a>`) : "";
    h += `<li><span class="sesion">${esc(REDES[p.sesion] || mayus(String(p.sesion)))}</span><span class="que">${esc(p.que)}</span>${ir}</li>`;
  }
  return `<ul class="lista pendientes">${h}</ul>`;
}

// ---------------------------------------------------------------- vistas
const V = {};
V.hoy = () => {
  const d = S.datos || {}, piezas = S.estado?.piezas || [];
  const ahora = new Date().toISOString();
  const semana = filasProximas().filter((f) => Date.parse(f.fecha) - Date.now() < 7 * 864e5).length;
  return `<section class="saludo"><p class="fecha-dia">${mayus(diaLargo(ahora))}</p>
    <p class="tenue">${hora(ahora)} · Ciudad de México</p>
    <div class="cifras"><div class="cifra"><b>${pendientes().length}</b><span>pendientes tuyos</span></div>
    <div class="cifra"><b>${semana}</b><span>salen en 7 días</span></div>
    <div class="cifra"><b>${piezas.filter((p) => p.estado === "publicada").length}</b><span>publicadas</span></div>
    <div class="cifra"><b>${(d.ideas || []).filter((i) => !["cerrada", "descartada"].includes(i.estado)).length + (S.estado?.inspiracion || []).length}</b><span>ideas e inspiración</span></div></div></section>
    <div class="dos"><div class="tarjeta vidrio"><h2>Lo que necesito de ti</h2>${S.editor ? listaPendientes() : entrarPrimero("Entra para ver tus pendientes.")}</div>
    <div class="tarjeta vidrio"><h2>Actividad</h2><ul class="lista">${(S.estado?.bitacora || []).slice(0, 7).map((b) => `<li><span class="tenue chico" style="min-width:92px">${fmt(b.fecha, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}</span><span>${esc(b.que)}</span></li>`).join("") || `<li class="tenue">Sin actividad.</li>`}</ul>
    ${(d.avisos || []).length ? `<h3 class="seccion">Avisos</h3><ul class="lista">${d.avisos.map((a) => `<li><span class="chip malo">!</span>${esc(a)}</li>`).join("")}</ul>` : ""}</div></div>
    <div class="tarjeta vidrio seccion"><div class="fila" style="justify-content:space-between"><h2>Próximas</h2><a class="tenue chico" href="#calendario">Ver calendario →</a></div>${tablaProximas(filasProximas())}</div>`;
};

const GRUPOS = [["Para aprobar", (p) => p.estado === "lista para aprobar"], ["Para subir desde la app", (p) => p.estado === "aprobada" && (p.solo_app || !API_PUBLICA.includes(p.red))],
  ["Programadas", (p) => ["programada", "publicando", "programada en la red"].includes(p.estado) || (p.estado === "aprobada" && API_PUBLICA.includes(p.red) && !p.solo_app)],
  ["Con fallo", (p) => p.estado === "fallo"], ["Borradores", (p) => p.estado === "borrador"], ["Publicadas", (p) => p.estado === "publicada"]];
V.piezas = () => {
  if (!S.editor) return entrarPrimero("Las piezas (textos listos para aprobar y publicar) son privadas.");
  const ps = S.estado.piezas.filter((p) => p.estado !== "cancelada");
  const tarjeta = (p) => `<a class="pieza vidrio" href="#pieza/${p.id}"><div class="fila">${chipRed(p.red)} ${chipEstado(p.pausada ? "en pausa" : p.estado)}
    <span class="tenue chico">${p.fecha ? fmt(p.fecha) : p.hora_sugerida ? "sugerida " + fmt(p.hora_sugerida) : "sin hora"}</span>${(p.comentarios || []).length ? `<span class="chip">💬 ${p.comentarios.length}</span>` : ""}</div>
    <h3 style="margin-top:8px">${esc(p.titulo || "Sin título")}</h3><div class="txt">${esc(p.texto)}</div><p class="paso-mini">${esc(siguiente(p)[0])}</p></a>`;
  return `<div class="fila" style="justify-content:space-between;margin-bottom:6px"><h1>Piezas</h1><div class="fila"><span class="tenue chico" id="vivo">● en vivo</span><a class="boton" href="#pieza/nueva">Nueva pieza</a></div></div>
    ${GRUPOS.map(([nombre, f]) => { const l = ps.filter(f); return l.length ? `<h2 class="seccion">${nombre} <span class="tenue chico">${l.length}</span></h2><div class="rejilla">${l.map(tarjeta).join("")}</div>` : ""; }).join("") ||
    `<div class="vacio vidrio">Aún no hay piezas.</div>`}`;
};

V.pieza = (id) => {
  if (!S.editor) return entrarPrimero("Entra para ver y editar piezas.");
  const p = id === "nueva" ? { red: "x", texto: "", titulo: "", estado: "borrador", historial: [] } : S.estado.piezas.find((x) => x.id === id);
  if (!p) return `<div class="vacio vidrio">No existe esa pieza.</div>`;
  const fechaLocal = p.fecha ? new Intl.DateTimeFormat("sv-SE", { timeZone: ZONA, dateStyle: "short", timeStyle: "short" }).format(new Date(p.fecha)).replace(" ", "T") : "";
  const publicable = API_PUBLICA.includes(p.red) && !p.solo_app;
  const cerrada = ["publicada", "publicando", "cancelada"].includes(p.estado);
  return `<a href="#piezas" class="tenue chico">← Piezas</a>${id !== "nueva" && !publicable ? `<div style="margin-top:10px;max-width:640px">${fichaManual(p)}</div>` : ""}<div class="dos" style="margin-top:10px">
    <div><form id="editor" class="tarjeta vidrio"><h2>${id === "nueva" ? "Nueva pieza" : esc(p.titulo || "Pieza")}</h2>
      <div class="fila">${chipEstado(p.pausada ? "en pausa" : p.estado)} ${p.aprobado ? `<span class="chip ok">aprobada ${fmt(p.aprobado.fecha)}</span>` : ""}
        ${p.publicada?.url ? `<a class="chip ok" href="${esc(seguro(p.publicada.url))}" target="_blank" rel="noopener">ver publicada ↗</a>` : ""}</div>
      ${p.error ? `<p class="revision"><span class="e">${esc(p.error)}</span></p>` : ""}
      <p class="paso-grande">Siguiente: <b>${esc(siguiente(p)[0])}</b></p>
      <label>Red</label><select name="red">${Object.entries(REDES).filter(([k]) => k !== "instagram-historias").map(([k, v]) => `<option value="${k}" ${k === p.red ? "selected" : ""}>${v}</option>`).join("")}</select>
      <label>Título interno</label><input name="titulo" value="${esc(p.titulo)}" maxlength="120">
      <label>Texto</label><textarea name="texto" spellcheck="true">${esc(p.texto)}</textarea><div class="contador" id="cont"></div>
      <div class="revision" id="rev"></div>
      <label>Fecha y hora (centro de México)</label><input type="datetime-local" name="fecha" value="${fechaLocal}">
      <p class="tenue chico">${p.hora_sugerida ? `Hora sugerida: <b>${fmt(p.hora_sugerida)}</b>${p.hora_motivo ? ` · ${esc(p.hora_motivo)}` : ""}. ` : ""}Si la dejas vacía, al aprobar la Matriz pone la mejor hora libre de esa red.</p>
      <label>Imágenes, video o PDF</label>
      <div id="archivos" class="archivos">${(p.archivos || []).map((x) => miniArchivo(archivoDe(x) || { id: x, nombre: "archivo", bytes: 0, estado: "subiendo", recibidas: 0, partes: "?" }, !cerrada)).join("")}</div>
      <input type="hidden" name="archivos" value="${esc((p.archivos || []).join(","))}">
      ${cerrada ? "" : `<input type="file" id="elegir-archivo" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,application/pdf" multiple hidden>
      <div class="fila"><button type="button" class="boton suave" id="agregar-archivo">Agregar archivo</button>${(S.estado?.archivos || []).some((a) => a.estado === "listo" && a.origen !== "inspiracion") ? `<select class="mini-sel" id="de-biblioteca"><option value="">O elige uno ya subido…</option>${(S.estado.archivos || []).filter((a) => a.estado === "listo" && a.origen !== "inspiracion").map((a) => `<option value="${a.id}">${esc(a.nombre)} · ${tam(a.bytes)}</option>`).join("")}</select>` : ""}<span class="tenue chico" id="progreso"></span></div>
      <p class="tenue chico">${p.red === "x" ? "X: hasta 4 imágenes (5 MB c/u) o un video de hasta 2:20." : p.red === "linkedin" ? "LinkedIn: un video MP4, un PDF (carrusel) o de 1 a 20 imágenes." : "Instagram y TikTok se suben desde la app: aquí lo dejas listo para descargarlo en tu teléfono."}</p>`}
      ${subidaHtml(p)}
      ${p.propuesta && !cerrada ? `<div class="tarjeta vidrio" style="margin:10px 0"><h3>La Matriz propone</h3><p class="tenue chico">${esc(p.propuesta.motivo)}</p>
        <div class="archivos">${p.propuesta.archivos.map((x) => miniArchivo(archivoDe(x))).join("")}</div>
        <div class="fila"><button type="button" class="boton acento" id="aceptar-propuesta">Agregar y aprobar</button><button type="button" class="boton suave" id="descartar-propuesta">Descartar</button></div>
        <p class="tenue chico">«Agregar y aprobar» pone esto en la pieza y la aprueba con la misma hora. No cambia el texto.</p></div>` : ""}
      <details ${p.media ? "open" : ""}><summary class="tenue chico">Enlace de referencia (Drive)</summary><input name="media" value="${esc(p.media)}" placeholder="https://drive.google.com/…"></details>
      <label class="check"><input type="checkbox" name="solo_app" value="1" ${p.solo_app ? "checked" : ""}> Prefiero subirla yo desde la app</label>
      ${p.red === "x" || p.responde_a ? `<label>Responde a (opcional, X): enlace del post</label><input name="responde_a" value="${p.responde_a ? `https://x.com/emilianomilla_/status/${esc(p.responde_a)}` : ""}" placeholder="https://x.com/emilianomilla_/status/…">
      <p class="tenue chico">Si lo llenas, esta pieza sale como respuesta a ese post (sirve para colgar un hilo de un post que ya salió).</p>` : ""}
      ${p.red === "x" || (p.hilo || []).length ? `<label>Respuestas propias (hilo, opcional, X)</label><textarea name="hilo" style="min-height:80px" placeholder="Primera respuesta&#10;---&#10;Segunda respuesta">${esc((p.hilo || []).join("\n---\n"))}</textarea>
      <p class="tenue chico">Salen justo después del post, cada una contestando a la anterior. Sepáralas con una línea «---». Máximo 5. Forman parte de lo que apruebas.</p>` : ""}
      <label>Nota interna</label><input name="nota" value="${esc(p.nota)}" maxlength="600">
      <div class="fila" style="margin-top:16px">
        ${cerrada ? "" : `<button class="boton" name="guardar">Guardar</button>`}
        ${id !== "nueva" && !cerrada ? `<button class="boton acento" type="button" id="aprobar">Aprobar</button>` : ""}
        ${id !== "nueva" && publicable && ["aprobada", "programada"].includes(p.estado) && !p.pausada ? `<button class="boton" type="button" id="publicar">Publicar ahora</button>` : ""}
        ${id !== "nueva" && !cerrada ? `<button class="boton suave" type="button" id="pausa">${p.pausada ? "Reanudar" : "Pausar"}</button>` : ""}
        ${p.estado === "publicando" ? `<button class="boton suave" type="button" id="salio">Sí salió</button><button class="boton suave" type="button" id="nosalio">No salió</button>` : ""}
        ${["aprobada", "programada en la red"].includes(p.estado) && !publicable ? `<button class="boton acento" type="button" id="salio">Ya la publiqué</button>` : ""}
        ${id !== "nueva" ? `<button class="boton suave" type="button" id="copiar">Copiar texto</button>` : ""}
        ${p.red === "x" && p.publicada?.id ? `<button class="boton suave" type="button" id="metricas">Leer métricas</button>` : ""}
        ${id !== "nueva" && !cerrada ? `<button class="boton peligro" type="button" id="cancelar">Cancelar</button>` : ""}
      </div>
      <p class="tenue chico" style="margin-top:12px">${publicable ? "Al aprobar, sale sola a su hora por la API oficial; si lleva archivos, el panel los sube a la red unas horas antes. Si cambias el texto, la red, la hora o los archivos, hay que volver a aprobar." : "Aprueba, descarga los archivos, copia el texto, súbela desde la app y marca «Ya la publiqué»."}</p>
    </form>
    ${id !== "nueva" ? `<div class="tarjeta vidrio seccion"><h3>Notas y confirmaciones antes de publicar</h3>
      <p class="tenue chico">Lo que escribas aquí lo leen las sesiones de Claude antes de tocar o publicar esta pieza. Si algo debe esperar, usa «Pausar».</p>
      <ul class="lista hilo">${(p.comentarios || []).map((c) => `<li><span class="chip ${c.quien === "Emi" ? "aviso" : ""}">${c.quien === "Emi" ? "Tú" : esc(c.quien)}</span><span>${esc(c.texto)} <span class="tenue chico">${fmt(c.fecha)}</span></span></li>`).join("") || `<li class="tenue">Sin notas.</li>`}</ul>
      <form id="comentario" class="fila" style="margin-top:8px"><input name="texto" placeholder="Ej.: confirmo la foto · espera a que suba el video" style="flex:1"><button class="boton">Anotar</button></form></div>` : ""}</div>
    <div><div class="previa" id="previa">${previa(p)}</div>
      ${p.metricas ? `<div class="tarjeta vidrio seccion"><h3>Métricas · ${esc(p.metricas.fuente)} · ${fmt(p.metricas.fecha)}</h3>${tablaValores(p.metricas.valores)}</div>` : ""}
      ${id !== "nueva" && p.estado === "publicada" ? capturaForm(p) : ""}
      ${(p.historial || []).length ? `<div class="tarjeta vidrio seccion"><h3>Historial</h3><ul class="lista">${p.historial.map((h) => `<li><span class="tenue chico">${fmt(h.fecha)}</span> ${esc(h.quien)}: ${esc(h.que)}</li>`).join("")}</ul></div>` : ""}
    </div></div>`;
};
// Ficha para subir la pieza a mano (TikTok, Instagram o «prefiero subirla yo»): fecha, descargas, texto, ajustes y pasos.
const PASOS_APP = {
  tiktok: "Abre TikTok → + → Subir → elige el video → Siguiente → pega la descripción → Editar portada → Publicar. También puedes programarla en tiktok.com/tiktokstudio (hasta 30 días antes).",
  instagram: "Abre Instagram → + → Reel o Publicación → elige el archivo → pega el texto → Portada → Compartir.",
  linkedin: "Abre LinkedIn → Crear publicación → agrega el archivo → pega el texto → Publicar (o el reloj para programar).",
  x: "Abre X → Publicar → agrega el archivo → pega el texto → Publicar.",
};
function faltan(iso) {
  const ms = Date.parse(iso) - Date.now();
  if (ms <= 0) return "ya es hora";
  const h = Math.floor(ms / 3600e3), d = Math.floor(h / 24);
  return d >= 1 ? `faltan ${d} día${d > 1 ? "s" : ""} y ${h % 24} h` : h >= 1 ? `faltan ${h} h ${Math.floor((ms % 3600e3) / 60e3)} min` : `faltan ${Math.max(1, Math.floor(ms / 60e3))} min`;
}
function fichaManual(p) {
  if (["cancelada"].includes(p.estado)) return "";
  const arch = (p.archivos || []).map(archivoDe).filter((a) => a && a.estado === "listo");
  const hayVideo = arch.some((a) => a.clase === "video"), dia = p.fecha ? diaClave(p.fecha) : hoyMX();
  const rol = (a) => a.clase === "video" ? "video" : hayVideo && a.clase !== "pdf" ? "portada" : a.clase === "pdf" ? "documento" : "imagen";
  const boton = (a, i) => `<a class="boton ${rol(a) === "video" ? "acento" : "suave"}" href="${srcArchivo(a)}?descargar=1&nombre=${dia}-${esc(p.red)}-${rol(a)}${arch.filter((x) => rol(x) === rol(a)).length > 1 ? "-" + (i + 1) : ""}">Descargar ${rol(a)}</a>`;
  const aj = p.app?.ajustes || [], marcas = (() => { try { return JSON.parse(localStorage.getItem("ajustes:" + p.id) || "[]"); } catch { return []; } })();
  const estado = p.estado === "publicada" ? "Publicada" : p.estado === "programada en la red" ? "Programada en la app" : p.estado === "aprobada" ? "Aprobada: súbela tú" : "Por aprobar";
  return `<div class="tarjeta vidrio ficha" style="margin-bottom:14px"><div class="fila" style="justify-content:space-between">${chipRed(p.red)}<span class="chip ${p.estado === "lista para aprobar" || p.estado === "borrador" ? "aviso" : "ok"}">${estado}</span></div>
    <p class="fecha-dia" style="margin:10px 0 0">${p.fecha ? mayus(diaLargo(p.fecha)) : "Sin fecha"}</p>
    <p class="tenue">${p.fecha ? `${hora(p.fecha)} · hora de México${p.estado === "publicada" ? "" : " · " + faltan(p.fecha)}` : "Ponle fecha y guarda."}</p>
    ${arch.length ? `<div class="fila" style="margin-top:12px">${arch.map(boton).join("")}</div>` : `<p class="tenue chico" style="margin-top:10px">Esta pieza no tiene archivos en el panel.</p>`}
    ${p.app?.portada ? `<p class="chico" style="margin-top:8px"><b>Portada:</b> ${esc(p.app.portada)}</p>` : ""}
    <div class="fila" style="margin-top:12px;justify-content:space-between"><h3>Descripción</h3><button class="boton suave" type="button" id="copiar-ficha">Copiar</button></div>
    <p class="chico" style="white-space:pre-wrap">${esc(p.texto)}</p><p class="tenue chico">${[...String(p.texto || "")].length}${LIMITES[p.red] ? " / " + LIMITES[p.red] : ""} caracteres</p>
    ${aj.length ? `<h3 style="margin-top:12px">Ajustes en la app</h3><ul class="lista">${aj.map((t, i) => `<li><label class="check" style="margin:0"><input type="checkbox" data-ajuste="${i}" ${marcas.includes(i) ? "checked" : ""}> ${esc(t)}</label></li>`).join("")}</ul>` : ""}
    <h3 style="margin-top:12px">Pasos</h3><p class="chico">${esc(PASOS_APP[p.red] || "")}</p>
    ${["aprobada", "programada en la red"].includes(p.estado) ? `<div class="fila" style="margin-top:12px"><button class="boton acento" type="button" id="salio-ficha">Ya la publiqué</button>${p.estado === "aprobada" ? `<button class="boton suave" type="button" id="programe-ficha">La programé en la app</button>` : ""}</div>` : ""}
    ${["lista para aprobar", "borrador"].includes(p.estado) ? `<p class="tenue chico" style="margin-top:10px">Primero apruébala (botón «Aprobar»).</p>` : ""}</div>`;
}
const ESTADO_SUBIDA = { pendiente: "por subir", subiendo: "subiendo", procesando: "la red lo procesa", lista: "listo en la red" };
function subidaHtml(p) {
  if (!(p.archivos || []).length || !p.subida) return p.publicar_al_terminar ? `<p class="tenue chico">Sale sola en cuanto la red termine de procesar los archivos.</p>` : "";
  return `<ul class="lista chico">${p.subida.items.map((i) => `<li><span class="chip ${i.estado === "lista" ? "ok" : "aviso"}">${esc(ESTADO_SUBIDA[i.estado] || i.estado)}</span>${esc(archivoDe(i.archivo)?.nombre || i.archivo)}</li>`).join("")}</ul>
    ${p.subida.error ? `<p class="revision"><span class="e">${esc(p.subida.error)}</span></p>` : ""}${p.publicar_al_terminar ? `<p class="tenue chico">Sale sola en cuanto la red termine de procesarlos.</p>` : ""}`;
}
const tablaValores = (v) => `<table>${Object.entries(v || {}).map(([k, n]) => `<tr><td>${esc(k.replace(/_/g, " "))}</td><td><b>${Number(n).toLocaleString("es-MX")}</b></td></tr>`).join("")}</table>`;
const capturaForm = (p) => `<form id="captura" class="tarjeta vidrio seccion"><h3>Anotar métricas de la app</h3>
  <p class="tenue chico">Copia los números tal como los da ${esc(REDES[p.red])}, uno por línea (<i>impresiones 1200</i>).</p>
  <textarea name="valores" style="min-height:100px" placeholder="impresiones 1200&#10;comentarios 8&#10;seguidores_ganados 3"></textarea>
  <button class="boton" style="margin-top:10px">Guardar métricas</button></form>`;

function semanaDe(f) { const d = new Date(f + "T12:00:00"); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; }
V.calendario = (q) => {
  const base = semanaDe(new URLSearchParams(q || "").get("desde") || hoyMX());
  const dias = [...Array(7)].map((_, i) => { const d = new Date(base); d.setDate(base.getDate() + i); return d.toISOString().slice(0, 10); });
  const items = [...(S.datos?.calendario || []).map((i) => ({ ...i, origen: "plan" })),
    ...(S.estado?.piezas || []).filter((p) => p.fecha && p.estado !== "cancelada").map((p) => ({ ...p, titulo: p.titulo || p.texto.slice(0, 40), origen: "pieza" }))];
  const enDia = (d) => items.filter((i) => diaClave(i.fecha) === d).sort((a, b) => a.fecha.localeCompare(b.fecha));
  const mover = (n) => { const d = new Date(base); d.setDate(d.getDate() + 7 * n); return d.toISOString().slice(0, 10); };
  return `<div class="fila" style="justify-content:space-between;margin-bottom:16px"><h1>Calendario</h1><div class="fila">
    <a class="boton suave" href="#calendario?desde=${mover(-1)}">←</a><a class="boton suave" href="#calendario">Hoy</a><a class="boton suave" href="#calendario?desde=${mover(1)}">→</a></div></div>
    <div class="calendario">${dias.map((d) => `<div class="dia vidrio ${d === hoyMX() ? "hoy" : ""}"><h3>${fmt(d + "T12:00:00-06:00", { weekday: "long", day: "numeric", month: "short" })}</h3>
    ${enDia(d).map((i) => `<${i.origen === "pieza" ? `a href="#pieza/${i.id}"` : "div"} class="ev">${hora(i.fecha)} ${chipRed(i.red)}<div>${esc(i.titulo)}</div><span class="tenue chico">${esc(i.estado)}${i.origen === "plan" ? " · plan" : ""}</span></${i.origen === "pieza" ? "a" : "div"}>`).join("") || `<p class="tenue chico">—</p>`}</div>`).join("")}</div>
    <p class="tenue chico seccion">Topes por red (los declara cada skill): ${Object.entries(S.datos?.redes || {}).map(([k, r]) => `${REDES[k] || k}: ${r.cadencia.max_por_dia}/día, ${r.cadencia.max_por_semana}/semana${r.cadencia.separacion_min_h ? `, ${r.cadencia.separacion_min_h} h entre piezas` : ""}`).join(" · ")}</p>`;
};

// Ideas por espacio: la Matriz propone el espacio y tú lo confirmas.
function bloqueEspacio(x, tipo) {
  if (x.espacio) return `<span class="chip">${esc(ESPACIOS[x.espacio])}</span>`;
  const prop = x.espacio_propuesto ? `<span class="chip aviso">propuesto: ${esc(ESPACIOS[x.espacio_propuesto])}</span><button class="mini" data-esp="${tipo}:${x.id}:${x.espacio_propuesto}">Confirmar</button>` : `<span class="chip">sin espacio</span>`;
  return `${prop}<select class="mini-sel" data-cambiar="${tipo}:${x.id}"><option value="">Mover a…</option>${Object.entries(ESPACIOS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>`;
}
V.ideas = (q) => {
  const filtro = new URLSearchParams(q || "").get("espacio") || "todas";
  const pasa = (x) => filtro === "todas" || (filtro === "sin" ? !x.espacio : x.espacio === filtro);
  const notas = (S.estado?.notas || []).filter(pasa), insp = (S.estado?.inspiracion || []).filter(pasa);
  const ideasRepo = (S.datos?.ideas || []).filter((i) => filtro === "todas" || i.espacio === filtro);
  const tabs = [["todas", "Todas"], ...Object.entries(ESPACIOS), ["sin", "Por confirmar"]].map(([k, v]) => `<a class="tab ${k === filtro ? "activa" : ""}" href="#ideas?espacio=${k}">${v}</a>`).join("");
  const A = { estilo: "Estilo", redaccion: "Redacción", edicion: "Edición", gancho: "Gancho", formato: "Formato", ritmo: "Ritmo", musica: "Música", que_tomar: "Qué tomar", evitar: "Qué evitar", para_que_red: "Para qué red" };
  return `<h1>Ideas</h1><nav class="tabs">${tabs}</nav>
    ${S.editor ? `<div class="dos seccion"><form id="inspiracion" class="tarjeta vidrio"><h3>Inspiración (Pinterest, TikTok, Reels, YouTube…)</h3>
      <label>Enlace</label><input name="url" placeholder="https://pin.it/… o https://www.tiktok.com/…" required>
      <label>¿Qué te llamó la atención?</label><textarea name="que_me_llamo" style="min-height:70px" placeholder="Los cortes, la tipografía, cómo arranca…"></textarea>
      <div class="fila" style="margin-top:8px"><select name="espacio" style="width:auto"><option value="">Espacio: que lo proponga la Matriz</option>${Object.entries(ESPACIOS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select><button class="boton">Guardar</button></div>
      <p class="tenue chico">El panel guarda el título, el autor y la miniatura del enlace; Claude la analiza (estilo, redacción, edición, gancho, ritmo, qué tomar) y propone el espacio.</p></form>
    <form id="nota" class="tarjeta vidrio"><h3>Idea, truco o tendencia</h3><textarea name="texto" style="min-height:96px" required></textarea>
      <div class="fila" style="margin-top:8px"><select name="tipo" style="width:auto"><option value="idea">Idea</option><option value="truco">Truco</option><option value="tendencia">Tendencia</option><option value="leccion">Lección</option></select>
      <select name="espacio" style="width:auto"><option value="">Espacio…</option>${Object.entries(ESPACIOS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>
      <select name="red" style="width:auto"><option value="todas">Todas las redes</option>${Object.entries(REDES).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select><button class="boton">Guardar</button></div></form></div>` : entrarPrimero("Entra para anotar ideas e inspiración.")}
    ${insp.length ? `<h2 class="seccion">Inspiración</h2><div class="rejilla">${insp.map((x) => `<div class="tarjeta vidrio insp"><div class="fila"><span class="chip">${esc(x.plataforma)}</span>${bloqueEspacio(x, "inspiracion")}</div>
      ${x.meta?.miniatura ? `<a href="${esc(seguro(x.url))}" target="_blank" rel="noopener"><img class="insp-mini" src="/api/archivo/${esc(x.meta.miniatura)}" alt="" loading="lazy"></a>` : ""}
      ${x.meta?.titulo ? `<p style="margin-top:8px"><b>${esc(x.meta.titulo.slice(0, 160))}</b>${x.meta.autor ? ` <span class="tenue chico">· ${esc(x.meta.autor)}</span>` : ""}</p>` : ""}
      <p style="margin-top:8px"><a href="${esc(seguro(x.url))}" target="_blank" rel="noopener">${esc(x.url.replace(/^https:\/\/(www\.)?/, "").slice(0, 60))} ↗</a></p>
      ${x.que_me_llamo ? `<p><span class="tenue chico">Te llamó la atención:</span><br>${esc(x.que_me_llamo)}</p>` : ""}
      ${x.analisis ? `<dl class="analisis">${Object.entries(A).filter(([k]) => x.analisis[k]).map(([k, v]) => `<dt>${v}</dt><dd>${esc(x.analisis[k])}</dd>`).join("")}</dl><p class="tenue chico">Análisis de Claude · ${fmt(x.analisis.fecha)}</p>`
        : `<p class="tenue chico">${S.estado?.llave_claude_auto ? "Claude la analiza en su siguiente revisión (13:00 o 21:00)." : "Por analizar: crea la llave de Claude automático en Ajustes para que se analice sola."}</p>`}</div>`).join("")}</div>` : ""}
    ${notas.length ? `<h2 class="seccion">Notas</h2><div class="tarjeta vidrio"><ul class="lista">${notas.map((n) => `<li style="flex-wrap:wrap"><span class="chip ${n.quien === "claude" ? "" : "aviso"}">${n.quien === "claude" ? "Matriz" : "Tú"}</span>${chipRed(n.red)}<span style="flex:1;min-width:200px"><b>${esc(n.tipo)}</b> · ${esc(n.texto)} <span class="tenue chico">${fmt(n.fecha)}</span></span>${bloqueEspacio(n, "nota")}</li>`).join("")}</ul></div>` : ""}
    ${ideasRepo.length ? `<h2 class="seccion">Ideas en marcha</h2>${ideasRepo.map((i) => `<div class="tarjeta vidrio" style="margin-bottom:12px"><div class="fila"><span class="chip">${esc(ESPACIOS[i.espacio] || i.espacio)}</span><span class="chip">${esc(i.pilar)}</span>${chipEstado(i.estado)}</div>
      <p style="margin-top:8px"><b>${esc(i.tesis)}</b></p>${i.postura_emi ? `<p class="tenue">Tu postura: «${esc(i.postura_emi.texto)}»</p>` : ""}</div>`).join("")}` : ""}
    ${!insp.length && !notas.length && !ideasRepo.length ? `<div class="vacio vidrio seccion">Nada en este espacio todavía.</div>` : ""}`;
};

V.crecer = () => {
  const c = S.crecer;
  if (!c) return `<div class="vacio vidrio">Sin datos de crecimiento.</div>`;
  const regla = (r) => `<li><span class="chip ${esc(r.certeza)}">${esc(r.certeza)}</span><span>${esc(r.regla)}</span></li>`;
  return `<h1>Crecer</h1><p class="tenue">Qué funciona en cada red, con su fuente. <span class="chip oficial">oficial</span> lo dice la plataforma · <span class="chip terceros">terceros</span> estudios · <span class="chip criterio">criterio</span> hipótesis que se prueba con tus métricas. Actualizado: ${esc(c.actualizado)}.</p>
    <div class="tarjeta vidrio seccion"><h2>Para todas</h2><ul class="lista">${c.comunes.map(regla).join("")}</ul></div>
    <div class="rejilla seccion">${Object.entries(c.redes).map(([k, r]) => `<div class="tarjeta vidrio"><div class="fila" style="justify-content:space-between"><h2>${esc(REDES[k] || k)}</h2>${chipRed(k)}</div>
      <h3>Cuándo publicar</h3><ul class="lista">${r.cuando.map(regla).join("")}</ul>
      <h3 class="seccion">Qué premia</h3><ul class="lista">${r.que_premia.map(regla).join("")}</ul>
      <h3 class="seccion">Hashtags y enlaces</h3><ul class="lista">${regla(r.hashtags)}${regla(r.enlaces)}</ul>
      <h3 class="seccion">Evitar</h3><ul class="lista">${r.evitar.map((e) => `<li>✕ ${esc(e)}</li>`).join("")}</ul>
      <h3 class="seccion">Post de emergencia</h3><p>${esc(r.emergencia)}</p><p class="tenue chico">Fuente: ${esc(r.fuente)}</p></div>`).join("")}</div>`;
};

V.metricas = () => {
  const ps = (S.estado?.piezas || []).filter((p) => p.metricas);
  const reg = S.datos?.registro || [], g = S.estado?.gasto_x;
  return `<h1>Métricas</h1><p class="tenue">Cada red cuenta distinto: aquí se ven en sus propias unidades. X se lee sola a las 48 h y a los 7 días; las demás, con tus números.</p>
    ${g ? `<div class="tarjeta vidrio"><h3>Gasto en la API de X este mes</h3><p><b>${g.usd.toFixed(3)} USD</b> de ${S.estado.tope_x} USD de tope · ${g.llamadas.length} llamadas</p></div>` : ""}
    <div class="rejilla seccion">${[...ps.map((p) => ({ red: p.red, titulo: p.titulo || p.texto.slice(0, 50), fecha: p.publicada?.fecha, m: p.metricas, url: p.publicada?.url })),
      ...reg.map((r) => ({ red: r.red, titulo: r.id, fecha: r.fecha, m: r.metricas }))].map((x) => `<div class="tarjeta vidrio"><div class="fila">${chipRed(x.red)}<span class="tenue chico">${fmt(x.fecha)}</span></div>
      <h3 style="margin-top:8px">${x.url ? `<a href="${esc(seguro(x.url))}" target="_blank" rel="noopener">${esc(x.titulo)} ↗</a>` : esc(x.titulo)}</h3>${tablaValores(x.m.valores)}<p class="tenue chico">${esc(x.m.fuente)}</p></div>`).join("") || `<div class="vacio vidrio">Aún no hay métricas. Llegan con la primera publicación.</div>`}</div>
    <div class="tarjeta vidrio seccion"><h2>Lecciones y experimentos</h2><ul class="lista">${(S.datos?.lecciones || []).map((l) => `<li><span class="chip">${esc(l.alcance)}</span>${esc(l.regla)}</li>`).join("")}
      ${(S.datos?.experimentos || []).map((e) => `<li><span class="chip aviso">experimento</span>${esc(e.hipotesis)} · ${esc(e.estado)}</li>`).join("")}</ul>
      ${!(S.datos?.lecciones || []).length && !(S.datos?.experimentos || []).length ? `<p class="tenue">Sin lecciones todavía.</p>` : ""}</div>`;
};

V.recursos = () => {
  const r = S.recursos || {}, enc = S.estado?.encargos || [], estados = S.datos?.estados_skills || {};
  return `<h1>Recursos</h1><div class="dos"><div>
    <div class="tarjeta vidrio"><h2>Cómo grabar</h2><ul class="lista pasos">${(r.grabar || []).map((p) => `<li>${esc(p)}</li>`).join("")}</ul></div>
    <div class="tarjeta vidrio seccion"><h2>Cómo sale un video</h2><ul class="lista pasos">${(r.pasos_video || []).map((p) => `<li>${esc(p)}</li>`).join("")}</ul></div>
    <div class="tarjeta vidrio seccion"><h2>Encargos para Claude</h2><p class="tenue chico">Lo que escribas aquí lo leen las sesiones de Claude y lo continúan.</p>
      ${S.editor ? `<form id="encargo"><textarea name="texto" style="min-height:80px"></textarea>
      <div class="fila" style="margin-top:8px"><select name="para" style="width:auto"><option value="matriz-redes">Matriz de Redes</option>${(r.skills || []).map((s) => `<option value="${esc(s.nombre)}">${esc(s.nombre)}</option>`).join("")}</select><button class="boton">Dejar encargo</button></div></form>` : entrarPrimero("Entra para dejar encargos.")}
      <ul class="lista seccion">${enc.map((e) => `<li style="display:block"><div class="fila"><span class="chip ${e.estado === "hecho" ? "ok" : "aviso"}">${esc(e.estado)}</span><span class="chip">${esc(e.para)}</span><span class="tenue chico">${fmt(e.fecha)}</span></div>
        <p style="margin:6px 0">${esc(e.texto)}</p>${e.respuestas.map((x) => `<p class="tenue chico">↳ ${esc(x.quien)}: ${esc(x.texto)}</p>`).join("")}</li>`).join("")}</ul></div></div>
    <div>${S.editor ? tarjetaArchivos() : ""}<div class="tarjeta vidrio ${S.editor ? "seccion" : ""}"><h2>Skills</h2><ul class="lista">${(r.skills || []).map((s) => `<li><a href="${esc(seguro(s.repo))}" target="_blank" rel="noopener"><b>${esc(s.nombre)}</b></a><span class="tenue">${esc(s.que)}</span></li>`).join("")}</ul></div>
    <div class="tarjeta vidrio seccion"><h2>Drive y enlaces privados</h2>${S.editor ? `<ul class="lista">${(S.estado.enlaces || []).map((d) => `<li><span class="chip">${esc(d.grupo)}</span><a href="${esc(seguro(d.url))}" target="_blank" rel="noopener">${esc(d.nombre)} ↗</a></li>`).join("") || `<li class="tenue">Sin enlaces.</li>`}</ul>
      <form id="enlace" class="fila" style="margin-top:10px"><input name="nombre" placeholder="Nombre" style="flex:1;min-width:120px"><input name="url" placeholder="https://drive.google.com/…" style="flex:2;min-width:160px"><button class="boton">Agregar</button></form>` :
      `<p class="tenue chico">Carpetas: ${(r.drive || []).map((d) => esc(d.nombre)).join(" · ")}. Se ven al entrar.</p>`}</div>
    <div class="tarjeta vidrio seccion"><h2>Enlaces</h2><ul class="lista">${(r.enlaces || []).map((d) => `<li><a href="${esc(seguro(d.url))}" target="_blank" rel="noopener">${esc(d.nombre)} ↗</a></li>`).join("")}</ul></div>
    <div class="tarjeta vidrio seccion"><h2>Estado de cada skill</h2><ul class="lista">${Object.entries(estados).map(([k, e]) => `<li>${chipRed(k)}${e.error ? `<span class="tenue chico">sin estado todavía</span>` : `<span>al día: ${esc(e.actualizado)} · ${e.publicados?.length || 0} publicados</span>`}</li>`).join("") || `<li class="tenue">Se llena con la actualización diaria.</li>`}</ul></div>
    </div></div>`;
};

V.ajustes = (q) => {
  if (!S.editor) return entrarPrimero("Entra para conectar tus redes.");
  const c = S.estado.conexiones, qs = new URLSearchParams(q || ""), msg = qs.get("linkedin"), msgx = qs.get("x");
  return `<h1>Ajustes</h1>${msg ? `<div class="tarjeta vidrio"><p>${msg === "ok" ? "✅ LinkedIn quedó conectado." : "LinkedIn: " + esc(msg)}</p></div>` : ""}${msgx ? `<div class="tarjeta vidrio"><p>${msgx === "ok" ? "✅ X quedó conectado." : "X: " + esc(msgx)}</p></div>` : ""}
    <div class="dos seccion"><div class="tarjeta vidrio"><div class="fila" style="justify-content:space-between"><h2>X</h2><span class="chip ${c.x ? "ok" : ""}">${c.x ? "conectado" : "sin conectar"}</span></div>
      <p class="tenue chico">console.x.com → tu app → User authentication settings: «Read and write», «Web App» y Callback URL <code>${esc(location.origin)}/api/x/volver</code>. Pega el Client ID y el Client Secret (OAuth 2.0) y toca «Conectar X».</p>
      <form id="llaves-x2"><label>Client ID</label><input name="client_id" autocomplete="off"><label>Client Secret</label><input name="client_secret" type="password" autocomplete="off">
      <div class="fila" style="margin-top:14px"><button class="boton">Guardar app de X</button><button class="boton acento" type="button" id="conectar-x" ${c.x_app ? "" : "disabled"}>${c.x && !c.x_media ? "Reconectar X" : "Conectar X"}</button>${c.x ? `<button class="boton peligro" type="button" data-borrar="x2">Desconectar</button>` : ""}</div></form>
      ${c.x ? `<p class="revision" style="margin-top:10px">${c.x_media ? `<span class="tenue chico">✓ Puede subir imágenes y videos.</span>` : `<span class="w">Para subir imágenes y videos, toca «Reconectar X» y autoriza: X pide un permiso nuevo («media.write»). No hace falta volver a pegar nada.</span>`}</p>` : ""}
      <details style="margin-top:14px"><summary class="tenue chico">Llaves de OAuth 1.0a (opcional)</summary><form id="llaves-x">
      <label>API Key</label><input name="api_key" autocomplete="off"><label>API Key Secret</label><input name="api_secret" type="password" autocomplete="off">
      <label>Access Token</label><input name="access_token" autocomplete="off"><label>Access Token Secret</label><input name="access_secret" type="password" autocomplete="off">
      <div class="fila" style="margin-top:14px"><button class="boton">Guardar llaves</button><button class="boton peligro" type="button" data-borrar="x">Borrar</button></div></form></details></div>
    <div class="tarjeta vidrio"><div class="fila" style="justify-content:space-between"><h2>LinkedIn</h2><span class="chip ${c.linkedin ? "ok" : ""}">${c.linkedin ? "conectado" : "sin conectar"}</span></div>
      <p class="tenue chico">linkedin.com/developers → app con «Share on LinkedIn» y «Sign In with LinkedIn using OpenID Connect». En Auth agrega <code>${esc(location.origin)}/api/linkedin/volver</code>. Pega el Client ID y el Secret y conecta.</p>
      <form id="llaves-li"><label>Client ID</label><input name="client_id" autocomplete="off"><label>Client Secret</label><input name="client_secret" type="password" autocomplete="off">
      <div class="fila" style="margin-top:14px"><button class="boton">Guardar app</button><button class="boton acento" type="button" id="conectar-li" ${c.linkedin_app ? "" : "disabled"}>Conectar LinkedIn</button>
      ${c.linkedin ? `<button class="boton peligro" type="button" data-borrar="linkedin">Desconectar</button>` : ""}</div></form></div></div>
    <div class="dos seccion"><div class="tarjeta vidrio"><div class="fila" style="justify-content:space-between"><h2>Claude automático</h2><span class="chip ${S.estado.llave_claude_auto ? "ok" : ""}">${S.estado.llave_claude_auto ? "activa" : "sin llave"}</span></div>
      <p class="tenue chico">Llave para las revisiones programadas de Claude (13:00 y 21:00): analizan tu inspiración, proponen espacios y dejan borradores y archivos. Nunca aprueban ni publican. ${S.estado.llave_claude_auto ? `Creada el ${fmt(S.estado.llave_claude_auto)}` : ""}</p>
      ${S.llaveMostrada ? `<p class="chico"><b>Cópiala ahora: no se vuelve a mostrar.</b></p><div class="fila"><input class="llave" id="llave-texto" readonly value="${esc(S.llaveMostrada)}" style="flex:1"><button class="boton acento" type="button" id="copiar-llave">Copiar</button></div>
        <p class="tenue chico">Pégala en el formulario seguro que te abre Claude en el chat. No la mandes por mensaje.</p>` : ""}
      <div class="fila" style="margin-top:12px"><button class="boton ${S.estado.llave_claude_auto ? "suave" : "acento"}" type="button" id="crear-llave">${S.estado.llave_claude_auto ? "Cambiar llave" : "Crear llave"}</button>${S.estado.llave_claude_auto ? `<button class="boton peligro" type="button" id="revocar-llave">Revocar</button>` : ""}</div></div>
    <div><div class="tarjeta vidrio"><div class="fila" style="justify-content:space-between"><h2>Seguridad</h2><span class="chip ok">segundo factor activo</span></div>
      <p class="tenue chico">Entras con tu contraseña y el código de tu app de autenticación. La sesión dura un día.${S.estado.segundo_factor ? ` Activo desde el ${fmt(S.estado.segundo_factor.desde, { day: "numeric", month: "long", year: "numeric" })}. Te quedan ${S.estado.segundo_factor.respaldo} códigos de respaldo.` : ""}</p>
      ${S.respaldoMostrado ? codigosHtml(S.respaldoMostrado) : ""}
      <div class="fila" style="margin-top:12px"><button class="boton suave" type="button" id="respaldo-nuevo">Códigos de respaldo nuevos</button><button class="boton suave" type="button" id="cambiar-telefono">Cambiar de teléfono</button></div>
      <p class="tenue chico" style="margin-top:14px">Cierra la sesión en todos tus equipos.</p><button class="boton peligro" type="button" id="salir-todo">Salir de todos lados</button></div>
    <div class="tarjeta vidrio seccion"><h2>Apariencia</h2><div class="fila"><button class="boton suave" data-tema="light">Blanco</button><button class="boton suave" data-tema="dark">Negro</button><button class="boton suave" data-tema="">Automático</button></div></div></div></div>`;
};

function tarjetaArchivos() {
  const lista = (S.estado?.archivos || []).filter((a) => a.origen !== "inspiracion");
  const usos = (id) => (S.estado?.piezas || []).filter((p) => (p.archivos || []).includes(id));
  return `<div class="tarjeta vidrio"><h2>Archivos</h2><p class="tenue chico">Videos, imágenes y PDF listos para publicar. Las sesiones de Claude (Editor Studio, Vox…) también los suben aquí. Se borran solos 45 días después de que sale la pieza.</p>
    <input type="file" id="archivo-suelto" accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,application/pdf" multiple hidden>
    <div class="fila"><button class="boton suave" type="button" id="agregar-suelto">Subir archivo</button><span class="tenue chico" id="progreso-suelto"></span></div>
    <ul class="lista seccion">${lista.map((a) => `<li style="flex-wrap:wrap"><span class="chip">${esc(a.clase)}</span><span style="flex:1;min-width:160px">${esc(a.nombre)} <span class="tenue chico">${tam(a.bytes)} · ${a.quien === "claude" ? "Claude" : a.quien === "Emi" ? "tú" : esc(a.quien)} · ${fmt(a.fecha)}${a.estado !== "listo" ? " · subiendo" : ""}</span>
      ${usos(a.id).map((p) => `<a class="chip" href="#pieza/${p.id}">${esc(REDES[p.red])}: ${esc((p.titulo || p.texto).slice(0, 30))}</a>`).join(" ")}</span>
      ${a.estado === "listo" ? `<a class="mini" href="/api/archivo/${a.id}?descargar=1">Descargar</a>` : ""}<button class="mini" type="button" data-borrar-archivo="${a.id}">Borrar</button></li>`).join("") || `<li class="tenue">Sin archivos.</li>`}</ul></div>`;
}
function entrarPrimero(msg) { return `<div class="vacio"><p>${esc(msg)}</p><button class="boton" data-entrar>Entrar</button></div>`; }

// ---------------------------------------------------------------- navegación, eventos y tiempo real
let vistaActual = "hoy";
function pintar() {
  const [ruta, q] = (location.hash.slice(1) || "hoy").split("?");
  const [vista, arg] = ruta.split("/");
  if (vista !== "ajustes") { S.llaveMostrada = null; S.respaldoMostrado = null; }
  vistaActual = vista;
  document.querySelectorAll("nav a").forEach((a) => (a.getAttribute("href") === `#${vista === "pieza" ? "piezas" : vista}` ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current")));
  $("#vista").innerHTML = (V[vista] || V.hoy)(arg || q, q);
  conectar(vista, arg);
}
function conectar(vista, arg) {
  document.querySelectorAll("[data-entrar]").forEach((b) => b.addEventListener("click", entrar));
  document.querySelectorAll("[data-tema]").forEach((b) => b.addEventListener("click", () => { const t = b.dataset.tema; try { t ? localStorage.setItem("tema", t) : localStorage.removeItem("tema"); } catch {} tema(); }));
  const ed = $("#editor");
  if (ed) {
    const actualizar = () => {
      const p = { red: ed.red.value, texto: ed.texto.value, media: ed.media.value, archivos: ed.archivos.value ? ed.archivos.value.split(",") : [], fecha: ed.fecha.value ? mxAISO(ed.fecha.value) : null,
        hilo: ed.hilo ? ed.hilo.value.split(/\n\s*-{3,}\s*\n/).map((t) => t.trim()).filter(Boolean) : [] };
      const r = revisar(p.texto, p.red);
      $("#cont").textContent = `${r.largo}${LIMITES[p.red] ? " / " + (p.red === "x" ? (S.estado?.limite_x || 280).toLocaleString("es-MX") : LIMITES[p.red]) : ""}${p.red === "x" ? " (enlace = 23, emoji = 2)" : ""}`;
      $("#cont").classList.toggle("malo", r.e.some((x) => x.includes("caracteres")));
      $("#rev").innerHTML = r.e.map((x) => `<p class="e">✕ ${esc(x)}</p>`).join("") + r.w.map((x) => `<p class="w">⚠ ${esc(x)}</p>`).join("") || `<p class="tenue">✓ Sin errores.</p>`;
      $("#previa").innerHTML = previa(p); masLi();
    };
    ed.addEventListener("input", () => { ed.dataset.sucio = "1"; actualizar(); }); actualizar();
    ed.addEventListener("submit", (ev) => accion(ev, async () => {
      const fd = Object.fromEntries(new FormData(ed));
      fd.solo_app = !!fd.solo_app;
      fd.fecha = fd.fecha ? mxAISO(fd.fecha) : "";
      const p = await api("/api/pieza", { ...fd, id: arg !== "nueva" ? arg : undefined });
      delete ed.dataset.sucio; aviso("Guardado."); location.hash = `#pieza/${p.id}`;
    }));
    const actual = (S.estado?.piezas || []).find((x) => x.id === arg);
    const btn = (id, ruta, msg, confirmar) => $(id)?.addEventListener("click", (ev) => accion(ev, async () => {
      if (confirmar && !confirm(confirmar)) return;
      await api(`/api/pieza/${arg}/${ruta}`, {}); aviso(msg);
    }));
    $("#aprobar")?.addEventListener("click", (ev) => accion(ev, async () => {
      if (ed.dataset.sucio) return aviso("Primero guarda los cambios.");
      const cuerpo = {};
      if (actual?.estado === "fallo") {
        if (!confirm("Esta pieza falló al publicarse. ¿Ya revisaste en la red que NO salió?")) return;
        cuerpo.confirmo_que_no_salio = true;
      } else if (!confirm(actual?.fecha ? `¿Apruebas este texto? Sale el ${fmt(actual.fecha)}.` : "¿Apruebas este texto? La Matriz le pondrá la mejor hora libre.")) return;
      const p = await api(`/api/pieza/${arg}/aprobar`, cuerpo);
      aviso(p.fecha ? `Aprobada · ${p.estado === "programada" ? "sale sola" : "súbela"} el ${fmt(p.fecha)}` : "Aprobada.");
    }));
    $("#publicar")?.addEventListener("click", (ev) => accion(ev, async () => {
      if (!confirm("¿Publicar ahora en la red?")) return;
      const r = await api(`/api/pieza/${arg}/publicar`, {});
      aviso(r.aviso || (r.estado === "publicada" ? "Publicada." : r.error ? `No salió: ${r.error}` : "Enviado a la red."));
    }));
    // Archivos: se suben al panel en partes de 4 MiB (3 a la vez, con reintentos) y se agregan a la pieza.
    $("#agregar-archivo")?.addEventListener("click", () => $("#elegir-archivo").click());
    $("#elegir-archivo")?.addEventListener("change", async (ev) => {
      const files = [...ev.target.files];
      if (!files.length) return;
      ed.dataset.sucio = "1";
      const b = $("#agregar-archivo"); b.disabled = true;
      try {
        for (const [i, f] of files.entries()) {
          const id = await subirArchivo(f, (x) => { $("#progreso").textContent = `${files.length > 1 ? `${i + 1}/${files.length} · ` : ""}${f.name}: ${Math.round(x * 100)}%`; });
          ed.archivos.value = [...(ed.archivos.value ? ed.archivos.value.split(",") : []), id].join(",");
        }
        if (API_PUBLICA.includes(ed.red.value)) ed.solo_app.checked = false;
        await cargar(true);
        pintarArchivos(ed);
        actualizar();
        if (arg !== "nueva") ed.requestSubmit(); else $("#progreso").textContent = "Listo. Ahora guarda la pieza.";
      } catch (e) { aviso(e.message); $("#progreso").textContent = ""; } finally { b.disabled = false; ev.target.value = ""; }
    });
    $("#aceptar-propuesta")?.addEventListener("click", (ev) => accion(ev, async () => {
      if (ed.dataset.sucio) return aviso("Primero guarda tus cambios.");
      if (!confirm("¿Agregar lo que propone la Matriz y aprobar la pieza?")) return;
      const r = await api(`/api/pieza/${arg}/propuesta`, { accion: "aceptar" });
      aviso(r.fecha ? `Aprobada · sale ${fmt(r.fecha)}` : "Aprobada.");
    }));
    $("#descartar-propuesta")?.addEventListener("click", (ev) => accion(ev, async () => { await api(`/api/pieza/${arg}/propuesta`, { accion: "descartar" }); aviso("Descartada."); }));
    $("#de-biblioteca")?.addEventListener("change", (ev) => {
      const id = ev.target.value;
      if (!id) return;
      const ids = ed.archivos.value ? ed.archivos.value.split(",") : [];
      if (!ids.includes(id)) ed.archivos.value = [...ids, id].join(",");
      if (API_PUBLICA.includes(ed.red.value)) ed.solo_app.checked = false;
      ed.dataset.sucio = "1"; pintarArchivos(ed); actualizar();
      if (arg !== "nueva") ed.requestSubmit(); else aviso("Agregado. Guarda la pieza.");
    });
    const quitar = (e) => {
      const q = e.target.closest("[data-quitar]");
      if (!q) return;
      ed.archivos.value = ed.archivos.value.split(",").filter((x) => x && x !== q.dataset.quitar).join(",");
      ed.dataset.sucio = "1"; pintarArchivos(ed); actualizar(); aviso("Quitado. Guarda para aplicar.");
    };
    $("#archivos")?.addEventListener("click", quitar);
    btn("#cancelar", "cancelar", "Cancelada.", "¿Cancelar esta pieza?");
    btn("#metricas", "metricas", "Métricas leídas.");
    $("#pausa")?.addEventListener("click", (ev) => accion(ev, async () => { await api(`/api/pieza/${arg}/pausa`, { pausada: !actual?.pausada }); aviso(actual?.pausada ? "Reanudada." : "En pausa: no saldrá hasta que la reanudes."); }));
    for (const [id, salio] of [["#salio", true], ["#nosalio", false]]) $(id)?.addEventListener("click", (ev) => accion(ev, async () => {
      const url = salio ? prompt("Pega el enlace del post (opcional):") || "" : "";
      await api(`/api/pieza/${arg}/resolver`, { salio, url }); aviso("Anotado.");
    }));
    $("#copiar-ficha")?.addEventListener("click", async () => { await copiar(actual?.texto || ed.texto.value, "Descripción copiada."); });
    $("#salio-ficha")?.addEventListener("click", (ev) => accion(ev, async () => {
      const url = prompt("Pega el enlace del video o post (opcional):") || "";
      await api(`/api/pieza/${arg}/resolver`, { salio: true, url }); aviso("Anotada como publicada.");
    }));
    $("#programe-ficha")?.addEventListener("click", (ev) => accion(ev, async () => { await api(`/api/pieza/${arg}/resolver`, { programada: true }); aviso("Anotado: programada en la app."); }));
    document.querySelectorAll("[data-ajuste]").forEach((c) => c.addEventListener("change", () => {
      const m = [...document.querySelectorAll("[data-ajuste]")].filter((x) => x.checked).map((x) => Number(x.dataset.ajuste));
      try { localStorage.setItem("ajustes:" + arg, JSON.stringify(m)); } catch {}
    }));
    $("#copiar")?.addEventListener("click", async () => { await copiar(ed.texto.value, "Texto copiado."); });
  }
  $("#comentario")?.addEventListener("submit", (ev) => accion(ev, async () => { await api(`/api/pieza/${arg}/comentario`, Object.fromEntries(new FormData(ev.target))); aviso("Anotado."); }));
  $("#captura")?.addEventListener("submit", (ev) => accion(ev, async () => {
    const valores = {};
    for (const l of ev.target.valores.value.split("\n")) { const m = l.trim().match(/^(.+?)\s+([\d.,]+)$/); if (m) valores[aplanar(m[1]).replace(/ /g, "_")] = Number(m[2].replace(/,/g, "")); }
    await api("/api/pieza/captura", { id: arg, valores }); aviso("Métricas guardadas.");
  }));
  $("#nota")?.addEventListener("submit", (ev) => accion(ev, async () => { await api("/api/nota", Object.fromEntries(new FormData(ev.target))); aviso("Anotado."); }));
  $("#inspiracion")?.addEventListener("submit", (ev) => accion(ev, async () => { await api("/api/inspiracion", Object.fromEntries(new FormData(ev.target))); aviso("Guardada: la Matriz la analizará."); }));
  document.querySelectorAll("[data-esp]").forEach((b) => b.addEventListener("click", (ev) => accion(ev, async () => { const [t, id, e] = b.dataset.esp.split(":"); await api(`/api/${t}/${id}/espacio`, { espacio: e }); aviso("Confirmado."); })));
  document.querySelectorAll("[data-cambiar]").forEach((s) => s.addEventListener("change", (ev) => { if (!s.value) return; accion(ev, async () => { const [t, id] = s.dataset.cambiar.split(":"); await api(`/api/${t}/${id}/espacio`, { espacio: s.value }); aviso("Movida."); }); }));
  $("#enlace")?.addEventListener("submit", (ev) => accion(ev, async () => { await api("/api/enlace", Object.fromEntries(new FormData(ev.target))); aviso("Enlace guardado."); }));
  $("#encargo")?.addEventListener("submit", (ev) => accion(ev, async () => { await api("/api/encargo", Object.fromEntries(new FormData(ev.target))); aviso("Encargo guardado."); }));
  $("#llaves-x")?.addEventListener("submit", (ev) => accion(ev, async () => { await api("/api/llaves/x", Object.fromEntries(new FormData(ev.target))); aviso("Llaves de X guardadas."); }));
  $("#llaves-x2")?.addEventListener("submit", (ev) => accion(ev, async () => { await api("/api/llaves/x-app", Object.fromEntries(new FormData(ev.target))); aviso("App de X guardada."); }));
  $("#conectar-x")?.addEventListener("click", (ev) => accion(ev, async () => { const r = await api("/api/x/conectar", {}); location.href = r.url; }, false));
  $("#llaves-li")?.addEventListener("submit", (ev) => accion(ev, async () => { await api("/api/llaves/linkedin-app", Object.fromEntries(new FormData(ev.target))); aviso("App de LinkedIn guardada."); }));
  $("#conectar-li")?.addEventListener("click", (ev) => accion(ev, async () => { const r = await api("/api/linkedin/conectar", {}); location.href = r.url; }, false));
  $("#respaldo-nuevo")?.addEventListener("click", (ev) => accion(ev, async () => {
    const codigo = await pedirCodigo("Códigos de respaldo nuevos", "Los anteriores dejan de servir.");
    if (!codigo) return;
    S.respaldoMostrado = (await api("/api/2fa/respaldo", { codigo })).respaldo;
  }));
  $("#cambiar-telefono")?.addEventListener("click", (ev) => accion(ev, async () => {
    const codigo = await pedirCodigo("Cambiar de teléfono", "Se cierran tus sesiones y enseguida escaneas el código nuevo con el otro teléfono.");
    if (!codigo) return;
    await api("/api/2fa/cambiar", { codigo });
    await cargar(true); pintar(); await activar2fa();
  }, false));
  $("#copiar-respaldo")?.addEventListener("click", async () => { await copiar(S.respaldoMostrado.join("\n"), "Códigos copiados."); });
  $("#salir-todo")?.addEventListener("click", (ev) => accion(ev, async () => { if (!confirm("¿Cerrar la sesión en todos tus equipos?")) return; await api("/api/salir-todo", {}); aviso("Listo."); }));
  $("#agregar-suelto")?.addEventListener("click", () => $("#archivo-suelto").click());
  $("#archivo-suelto")?.addEventListener("change", async (ev) => {
    const files = [...ev.target.files];
    S.subiendo = true;
    try {
      for (const [i, f] of files.entries()) await subirArchivo(f, (x) => { $("#progreso-suelto").textContent = `${files.length > 1 ? `${i + 1}/${files.length} · ` : ""}${f.name}: ${Math.round(x * 100)}%`; });
      aviso("Subido."); await cargar(true); pintar();
    } catch (e) { aviso(e.message); } finally { S.subiendo = false; }
  });
  document.querySelectorAll("[data-borrar-archivo]").forEach((b) => b.addEventListener("click", (ev) => accion(ev, async () => {
    if (!confirm("¿Borrar este archivo del panel?")) return; await api(`/api/archivo/${b.dataset.borrarArchivo}/borrar`, {}); aviso("Borrado.");
  })));
  $("#crear-llave")?.addEventListener("click", (ev) => accion(ev, async () => {
    if (S.estado.llave_claude_auto && !confirm("La llave actual deja de servir. ¿Crear una nueva?")) return;
    S.llaveMostrada = (await api("/api/llave-claude", {})).llave;
  }));
  $("#copiar-llave")?.addEventListener("click", async () => { await copiar(S.llaveMostrada, "Llave copiada."); });
  $("#revocar-llave")?.addEventListener("click", (ev) => accion(ev, async () => {
    if (!confirm("¿Revocar la llave? Las revisiones automáticas dejan de entrar al panel.")) return;
    await api("/api/llave-claude", { accion: "revocar" }); S.llaveMostrada = null; aviso("Revocada.");
  }));
  document.querySelectorAll("[data-borrar]").forEach((b) => b.addEventListener("click", (ev) => accion(ev, async () => {
    if (!confirm("¿Borrar estas credenciales del panel?")) return; await api("/api/llaves/borrar", { nombre: b.dataset.borrar }); aviso("Borradas.");
  })));
  masLi();
}
function pintarArchivos(ed) {
  const ids = ed.archivos.value ? ed.archivos.value.split(",") : [];
  $("#archivos").innerHTML = ids.map((x) => miniArchivo(archivoDe(x), true)).join("");
}
const TIPO_EXT = { jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", mp4: "video/mp4", mov: "video/quicktime", pdf: "application/pdf" };
async function medidas(f) {
  const tope = (pr) => Promise.race([pr, new Promise((r) => setTimeout(() => r({}), 4000))]);
  try {
    if (f.type.startsWith("image/")) return await tope(createImageBitmap(f).then((b) => ({ ancho: b.width, alto: b.height })));
    if (f.type.startsWith("video/")) return await tope(new Promise((r) => {
      const v = document.createElement("video"); v.preload = "metadata"; v.muted = true;
      v.onloadedmetadata = () => { r({ ancho: v.videoWidth, alto: v.videoHeight, duracion: v.duration }); URL.revokeObjectURL(v.src); };
      v.onerror = () => r({}); v.src = URL.createObjectURL(f);
    }));
  } catch {}
  return {};
}
async function subirArchivo(f, progreso) {
  const tipo = f.type || TIPO_EXT[(f.name.split(".").pop() || "").toLowerCase()] || "";
  const a = await api("/api/archivo", { nombre: f.name, tipo, bytes: f.size, ...(await medidas(f)) });
  const cola = [...Array(a.partes).keys()];
  let hechas = 0;
  const trabajador = async () => {
    while (cola.length) {
      const n = cola.shift();
      for (let intento = 0; ; intento++) {
        try {
          const r = await fetch(`/api/archivo/${a.id}/${n}`, { method: "PUT", credentials: "same-origin", headers: { "Content-Type": "application/octet-stream" }, body: f.slice(n * a.parte, Math.min(f.size, (n + 1) * a.parte)) });
          if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Error ${r.status}`);
          break;
        } catch (e) { if (intento >= 3) throw e; await new Promise((r) => setTimeout(r, 1500 * (intento + 1))); }
      }
      progreso(++hechas / a.partes);
    }
  };
  await Promise.all([trabajador(), trabajador(), trabajador()]);
  return a.id;
}
function masLi() { document.querySelectorAll(".pv-li .mas").forEach((m) => m.addEventListener("click", () => { const t = m.closest(".txt"); t.textContent = t.dataset.largo; })); }
// «2026-11-17T09:00» en hora del centro de México (sin horario de verano desde 2022: UTC−6).
const mxAISO = (local) => new Date(`${local}:00-06:00`).toISOString();
async function accion(ev, f, recargar = true) {
  ev.preventDefault();
  const b = ev.submitter || ev.currentTarget; if (b && b.tagName === "BUTTON") b.disabled = true;
  try { await f(); if (recargar) { await cargar(true); pintar(); } } catch (e) { aviso(e.message); } finally { if (b && b.tagName === "BUTTON") b.disabled = false; }
}
// Tiempo real: cada 20 s, si la pestaña está a la vista y no estás escribiendo, se actualiza sola.
setInterval(async () => {
  if (document.visibilityState !== "visible" || !S.editor) return;
  const activo = document.activeElement;
  if (activo && /INPUT|TEXTAREA|SELECT/.test(activo.tagName)) return;
  if ($("#editor")?.dataset.sucio || $("#dialogo")?.open || S.subiendo) return;
  const antes = JSON.stringify(S.estado);
  await cargar(true);
  if (JSON.stringify(S.estado) !== antes) { const y = scrollY; pintar(); scrollTo(0, y); }
}, 20000);
const campoCodigo = (oculto = false) => `<div id="campo-codigo"${oculto ? " hidden" : ""}><label>Código de tu app de autenticación</label>
  <input name="codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="12" placeholder="123456" spellcheck="false">
  <p class="tenue chico">Si no tienes el teléfono, escribe uno de tus códigos de respaldo.</p></div>`;
async function entrar() {
  if (S.falta2fa) return activar2fa();
  const d = $("#dialogo");
  d.innerHTML = `<form method="dialog" id="f-entrar"><h2>Entrar</h2><label>Contraseña</label><input type="password" name="clave" autocomplete="current-password" required autofocus>
    ${campoCodigo(!S.segundo_factor)}
    <div class="fila" style="margin-top:14px"><button class="boton" value="ok">Entrar</button><button class="boton suave" value="no" formnovalidate>Cancelar</button></div></form>`;
  d.showModal();
  $("#f-entrar").addEventListener("submit", async (ev) => {
    if (ev.submitter?.value !== "ok") return;
    ev.preventDefault();
    const f = ev.target;
    try {
      const r = await api("/api/entrar", { clave: f.clave.value, codigo: f.codigo.value });
      d.close(); await cargar(); pintar();
      if (r.falta2fa) return activar2fa();
      aviso("Listo.");
    } catch (e) {
      if (e.datos?.pide_codigo) { $("#campo-codigo").hidden = false; f.codigo.value = ""; f.codigo.focus(); }
      aviso(e.message);
    }
  });
}
// Pide un código vigente (o de respaldo) para confirmar un cambio de seguridad. Devuelve el texto o null.
function pedirCodigo(titulo, nota) {
  const d = $("#dialogo");
  d.innerHTML = `<form method="dialog" id="f-codigo"><h2>${esc(titulo)}</h2><p class="tenue chico">${esc(nota)}</p>${campoCodigo()}
    <div class="fila" style="margin-top:14px"><button class="boton acento" value="ok">Seguir</button><button class="boton suave" value="no" formnovalidate>Cancelar</button></div></form>`;
  d.showModal();
  $("#f-codigo").codigo.focus();
  return new Promise((listo) => d.addEventListener("close", () => listo(d.returnValue === "ok" ? $("#f-codigo")?.codigo.value.trim() || null : null), { once: true }));
}
const codigosHtml = (lista) => `<p class="chico" style="margin-top:12px"><b>Guárdalos ahora en un lugar seguro: no se vuelven a mostrar.</b> Cada uno sirve una sola vez si no tienes el teléfono.</p>
  <ol class="codigos">${lista.map((c) => `<li>${esc(c)}</li>`).join("")}</ol><button class="boton suave" type="button" id="copiar-respaldo">Copiar</button>`;
// Activar el segundo factor: QR para la app, código de comprobación y códigos de respaldo.
async function activar2fa() {
  const d = $("#dialogo");
  let prep;
  try { prep = await api("/api/2fa/preparar", {}); } catch (e) { aviso(e.message); await cargar(); pintar(); return; }
  const { qrSvg } = await import("./qr.js");
  const grupos = prep.semilla.match(/.{1,4}/g).join(" ");
  d.innerHTML = `<form id="f-2fa"><h2>Activa tu segundo factor</h2>
    <p class="tenue chico">Desde hoy el panel pide, además de tu contraseña, un código de 6 dígitos que cambia cada 30 segundos.</p>
    <ol class="pasos chico"><li>Abre tu app de autenticación (Contraseñas de iPhone, Google Authenticator, 1Password o Authy).</li><li>Escanea este código.</li><li>Escribe los 6 dígitos que te muestra.</li></ol>
    <div class="qr">${qrSvg(prep.uri)}</div>
    <p class="tenue chico">¿No puedes escanear? <a href="${esc(prep.uri)}">Ábrelo en la app</a> o escribe esta clave a mano.</p>
    <p><code class="semilla">${esc(grupos)}</code></p>
    <label>Código de 6 dígitos</label><input name="codigo" inputmode="numeric" autocomplete="one-time-code" maxlength="6" pattern="\\d{6}" required autofocus>
    <div class="fila" style="margin-top:14px"><button class="boton acento">Activar</button><button class="boton suave" type="button" id="cancelar-2fa">Ahora no</button></div></form>`;
  if (!d.open) d.showModal();
  $("#cancelar-2fa").addEventListener("click", () => d.close());
  $("#f-2fa").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const b = ev.submitter; if (b) b.disabled = true;
    try {
      const r = await api("/api/2fa/activar", { codigo: ev.target.codigo.value.trim() });
      d.innerHTML = `<div><h2>Segundo factor activo</h2>${codigosHtml(r.respaldo)}
        <div class="fila" style="margin-top:14px"><button class="boton acento" type="button" id="listo-2fa">Ya los guardé</button></div></div>`;
      $("#copiar-respaldo").addEventListener("click", async () => { await copiar(r.respaldo.join("\n"), "Códigos copiados."); });
      $("#listo-2fa").addEventListener("click", async () => { d.close(); await cargar(); pintar(); aviso("Listo."); });
    } catch (e) { aviso(e.message); if (b) b.disabled = false; }
  });
}
$("#sesion").addEventListener("click", async () => { if (S.editor || S.falta2fa) { await api("/api/salir", {}); await cargar(); pintar(); } else entrar(); });
function tema() { let t = null; try { t = localStorage.getItem("tema"); } catch {} t ? document.documentElement.setAttribute("data-theme", t) : document.documentElement.removeAttribute("data-theme"); }
async function alta(token) {
  const d = $("#dialogo");
  d.innerHTML = `<form id="f-alta"><h2>Crea tu contraseña</h2><p class="tenue chico">Este enlace sirve una sola vez. Usa al menos 10 caracteres.</p>
    <label>Contraseña nueva</label><input type="password" name="clave" autocomplete="new-password" minlength="10" required autofocus>
    <label>Repítela</label><input type="password" name="otra" autocomplete="new-password" minlength="10" required>
    <div class="fila" style="margin-top:14px"><button class="boton acento">Crear y entrar</button></div></form>`;
  d.showModal();
  $("#f-alta").addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const f = ev.target;
    if (f.clave.value !== f.otra.value) return aviso("No coinciden.");
    try { await api("/api/alta", { alta: token, clave: f.clave.value }); d.close(); history.replaceState(null, "", "#hoy"); await cargar(); pintar(); await activar2fa(); } catch (e) { aviso(e.message); }
  });
}
window.addEventListener("hashchange", pintar);
tema();
const altaToken = location.hash.startsWith("#alta=") ? location.hash.slice(6) : null;
if (altaToken) history.replaceState(null, "", "#hoy");
await cargar();
pintar();
if (altaToken && !S.editor && !S.falta2fa) alta(altaToken);
else if (S.falta2fa) activar2fa();
