/* =====================================================================
   Tareas y mesas · Panel CVA
   ---------------------------------------------------------------------
   - El admin entra por /admin.php (con contraseña), crea tareas
     (CLASE, EVALUACIÓN, INFORME u OTRO, con su descripción; la fecha
     y hora se registran solas), arma las mesas de cada tarea y prende
     o apaga cada una. Puede haber varias activas a la vez; los
     catadores solo ven las activas.
   - mesa.php entrega las tareas activas como CVA_CONFIG = {tareas:[...]}
     y, al admin, todas las tareas en CVA_ADMIN.tareas.
   - Cada catador elige tarea y mesa (o usa un link directo
     ?tarea=ID&mesa=3). Sus tazas se guardan por tarea y mesa.
   ===================================================================== */
(function cvaTareas(DATA, ADMIN) {
  // El enlace normal siempre se ve como catador, aunque haya sesión de admin en el navegador.
  if (ADMIN && !/[?&]admin(=|&|$)/.test(location.search)) { ADMIN = null; window.CVA_ADMIN = null; window.CVA_VISTA_CATADOR = true; }
  var TIPOS = ["CLASE", "EVALUACIÓN", "INFORME", "OTRO"];
  var K_ACTUAL = "cva-mesa-actual", K_GUARDADAS = "cva-mesas-guardadas", K_TAREA_ADMIN = "cva-admin-tarea";

  function ls(k, v) {
    try {
      if (v === undefined) return JSON.parse(localStorage.getItem(k) || "null");
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) { return null; }
  }
  function norm(m) {
    var names = (Array.isArray(m && m.muestras) ? m.muestras : []).slice(0, MAX_SAMPLES)
      .map(function (n) { return String(n == null ? "" : n); });
    if (!names.length) names = [""];
    var lim = function (v) { v = parseInt(v, 10); return isNaN(v) ? 5 : Math.min(10, Math.max(1, v)); };
    var tz = m && m.tazas;
    return { mesa: String(m && m.mesa != null ? m.mesa : "").trim() || "—", muestras: names,
             tazas: names.map(function (_, i) { return lim(Array.isArray(tz) ? tz[i] : tz); }) };
  }
  function esc2(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function fecha(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return "";
    return d.toLocaleString("es-PE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Lima" });
  }
  function esEvaluacion(t) { return !!t && String(t.tipo).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase() === "EVALUACION"; }
  function titulo(t) { return t ? t.tipo + (t.detalle ? " · " + t.detalle : "") : ""; }

  var TAREAS = ADMIN && Array.isArray(ADMIN.tareas) ? ADMIN.tareas : [];
  var ACTIVAS = DATA && Array.isArray(DATA.tareas) ? DATA.tareas : []; // lo que ven los catadores
  var TAREA = null, MESAS = [];
  if (ADMIN) { // el admin trabaja sobre la tarea que eligió (activa o no)
    var guardada = buscarTarea(ls(K_TAREA_ADMIN));
    var activa = TAREAS.filter(function (t) { return t.activa; })[0];
    usarTarea(guardada || activa || TAREAS[0] || null);
  }
  function buscarTarea(id) { var L = ADMIN ? TAREAS : ACTIVAS; for (var i = 0; i < L.length; i++) if (L[i].id === id) return L[i]; return null; }
  function mesasDe(t) { return t ? (t.mesas || []).map(norm) : []; }
  function totalMesas() { return ACTIVAS.reduce(function (a, t) { return a + (t.mesas || []).length; }, 0); }
  function usarTarea(t) { TAREA = t; MESAS = mesasDe(t); if (ADMIN) ls(K_TAREA_ADMIN, t ? t.id : null); }

  function clave(m, t) { t = t || TAREA; return (t ? t.id : "") + "|" + m.mesa; }
  function firma(m, t) { t = t || TAREA; return JSON.stringify([t ? t.id : "", m.mesa, m.muestras, m.tazas]); }
  function buscar(id) { for (var i = 0; i < MESAS.length; i++) if (MESAS[i].mesa === id) return MESAS[i]; return null; }

  /* ---------- Cambiar de mesa (o de tarea) sin perder las tazas de cada una ---------- */
  function guardarActual() {
    if (!config.clave) return;
    var g = ls(K_GUARDADAS) || {};
    g[config.clave] = { sig: config.sig || null, samples: samples };
    ls(K_GUARDADAS, g);
  }
  function entrar(m, configured) {
    var sig = firma(m), k = clave(m);
    if (config.clave !== k) {
      guardarActual();
      var prev = (ls(K_GUARDADAS) || {})[k];
      samples = (prev && Array.isArray(prev.samples) && (ADMIN || prev.sig === sig)) ? prev.samples : freshSamples(false);
    } else if (!ADMIN && config.sig !== sig) {
      samples = freshSamples(false); // el admin cambió esta mesa: se empieza de cero
    }
    var pad = freshSamples(false);
    for (var i = samples.length; i < MAX_SAMPLES; i++) samples.push(pad[i]);
    m.muestras.forEach(function (n, i) { samples[i].desc = n; samples[i].example = false; });
    config = { mesa: m.mesa, count: m.muestras.length, configured: configured, sig: sig, clave: k };
    N_SAMPLES = m.muestras.length;
    MAX_CUPS = m.tazas[0];
    ls(K_ACTUAL, k);
    persist();
  }
  function salirDeMesa() { guardarActual(); samples = freshSamples(false); config = { mesa: "", count: 6, configured: false }; N_SAMPLES = 6; }

  /* Mesa abierta, tazas de cada muestra y primera muestra sin terminar */
  function mesaActual() { return TAREA && config.clave ? buscar(config.mesa) : null; }
  var FORMATOS = { "9": "SCA Score Calculator (1–9)", "15": "Descriptive Form (1–15)" };
  function escalaDe(t) { return t && t.formato === "15" ? 15 : 9; }
  window.cvaEscala = function () { return escalaDe(TAREA); };
  window.cvaTazas = function (i) { var m = mesaActual(); return m && m.tazas[i] ? m.tazas[i] : 5; };
  function irAMesa() {
    var i = 0; while (i < N_SAMPLES - 1 && samples[i].cups && samples[i].cups.length) i++;
    navigate("muestra-" + code(i));
  }
  function estadoMuestra(s0) {
    if (!s0) return { tipo: "nada", txt: "Sin empezar" };
    if (s0.cups && s0.cups.length) {
      var r = result(s0);
      if (s0.ev && !s0.ev.ok) return { tipo: "va", txt: "Por confirmar", score: r.score }; // completa pero aún no confirmada
      return { tipo: "ok", txt: fmt(r.score), score: r.score };
    }
    var faltan = s0.ev ? s0.ev.r.filter(function (v) { return !(v >= 1); }).length : 8;
    return faltan < 8 ? { tipo: "va", txt: "Faltan " + faltan } : { tipo: "nada", txt: "Sin empezar" };
  }

  /* ---------- Vistas extra: elegir mesa y "sin tarea activa" ---------- */
  var elegir = false;
  var wrap = document.querySelector(".wrap");
  var vista = document.createElement("div");
  vista.className = "view"; vista.id = "view-mesas"; vista.hidden = true;
  vista.innerHTML =
    '<div class="cfg"><header><div class="brand"><h1 id="pick-h1">Elige tu mesa</h1>' +
    '<p id="pick-p"></p></div></header>' +
    '<div class="field" id="mesa-busca-caja" style="margin-bottom:14px"><label for="mesa-busca">Buscar mesa</label>' +
    '<input id="mesa-busca" type="search" inputmode="numeric" placeholder="Escribe el número de mesa"></div>' +
    '<div id="mesas-lista" class="stack"></div></div>';
  var espera = document.createElement("div");
  espera.className = "view"; espera.id = "view-espera"; espera.hidden = true;
  espera.innerHTML = '<div class="cfg"><div class="card empty-card"><h2 style="font-size:22px;margin-bottom:8px">No hay tareas activas</h2>' +
    '<p>Cuando el admin active una tarea, aparecerá aquí. Recarga la página en un momento.</p>' +
    '<button type="button" class="primary" onclick="location.reload()">Recargar</button></div></div>';
  wrap.prepend(espera); wrap.prepend(vista);

  var pasoTarea = null; // catador: null = lista de tareas activas; id = mesas de esa tarea
  document.getElementById("mesa-busca").addEventListener("input", function () { pintarLista(); });
  document.getElementById("mesas-lista").addEventListener("click", function (e) {
    var bt = e.target.closest("[data-tarea],[data-volver],[data-continuar]");
    if (bt) {
      if (bt.dataset.continuar) {
        var par = bt.dataset.continuar.split("|"), tc = buscarTarea(par[0]);
        if (tc) { usarTarea(tc); var mc = buscar(par.slice(1).join("|")); if (mc) { entrar(mc, true); elegir = false; actualizarCambiar(); irAMesa(); return; } }
      }
      pasoTarea = bt.dataset.tarea || null;
      document.getElementById("mesa-busca").value = "";
      pintarLista(); window.scrollTo(0, 0); return;
    }
    var b = e.target.closest("[data-mesa]"); if (!b) return;
    var t = ADMIN ? TAREA : buscarTarea(b.dataset.t); if (!t) return;
    if (!ADMIN) usarTarea(t);
    var m = buscar(b.dataset.mesa); if (!m) return;
    entrar(m, true); elegir = false; actualizarCambiar(); irAMesa();
  });
  function avanceTarea(t) {
    var ms = mesasDe(t), ok = 0, va = 0;
    ms.forEach(function (m) { var p = progreso(m, t); if (p.tipo === "ok") ok++; else if (p.tipo === "va") va++; });
    return { total: ms.length, ok: ok, va: va };
  }
  function pintarTareasActivas() {
    document.getElementById("pick-h1").textContent = "Tareas activas";
    document.getElementById("pick-p").textContent = "Elige la tarea en la que vas a catar.";
    var caja = document.getElementById("mesa-busca-caja"); caja.hidden = true; caja.style.display = "none";
    var html = "";
    var ult = String(ls(K_ACTUAL) || ""), cont = null;
    ACTIVAS.forEach(function (t) { mesasDe(t).forEach(function (m) { if (clave(m, t) === ult) cont = { t: t, m: m }; }); });
    if (cont) {
      var pc = progreso(cont.m, cont.t);
      html += '<button type="button" class="card continuar" data-continuar="' + esc2(clave(cont.m, cont.t)) + '">' +
        '<span class="cont-tit">Continuar donde te quedaste</span>' +
        '<span class="cont-det">' + esc2(cont.t.tipo) + (cont.t.detalle ? " · " + esc2(cont.t.detalle) : "") + ' · Mesa ' + esc2(cont.m.mesa) + ' · ' + esc2(pc.txt) + '</span></button>';
    }
    html += '<div class="samples">' + ACTIVAS.map(function (t) {
      var a = avanceTarea(t);
      return '<button type="button" class="sample tarea-card" data-tarea="' + esc2(t.id) + '">' +
        '<div class="top"><span class="pill tarea-tipo">' + esc2(t.tipo) + '</span><span class="tag escala">' + FORMATOS[escalaDe(t) === 15 ? "15" : "9"] + '</span></div>' +
        '<div class="val" style="font-size:20px;line-height:1.2">' + (esc2(t.detalle) || esc2(t.tipo)) + '</div>' +
        '<div class="desc">Registrada el ' + esc2(fecha(t.creada)) + '</div>' +
        '<div class="meta">' + a.total + ' mesa' + (a.total === 1 ? "" : "s") + (a.ok ? ' · ' + a.ok + ' evaluada' + (a.ok === 1 ? "" : "s") : "") + (a.va ? ' · ' + a.va + ' en proceso' : "") + '</div></button>';
    }).join("") + '</div>';
    document.getElementById("mesas-lista").innerHTML = html;
  }
  function pintarLista() {
    if (!ADMIN && !pasoTarea) { pintarTareasActivas(); return; }
    var g = ls(K_GUARDADAS) || {};
    var q = ((document.getElementById("mesa-busca") || {}).value || "").trim().toLowerCase();
    var caja = document.getElementById("mesa-busca-caja");
    var tSel = ADMIN ? TAREA : buscarTarea(pasoTarea);
    if (!tSel) { pasoTarea = null; pintarTareasActivas(); return; }
    var total = mesasDe(tSel).length;
    caja.hidden = total <= 8; caja.style.display = total <= 8 ? "none" : "";
    document.getElementById("pick-h1").textContent = "Elige tu mesa";
    document.getElementById("pick-p").textContent = "Toca la mesa en la que vas a catar. Puedes cambiarla después.";
    var grupos = [tSel];
    document.getElementById("mesas-lista").innerHTML = (ADMIN ? "" : '<button type="button" class="volver-tareas" data-volver="1">← Tareas activas</button>') + grupos.map(function (t) {
      var mesas = mesasDe(t).filter(function (m) { return !q || m.mesa.toLowerCase().indexOf(q) === 0 || m.muestras.join(" ").toLowerCase().indexOf(q) >= 0; });
      if (!mesas.length) return "";
      return '<section><div class="mesa-chip" style="margin:0 0 10px"><b>' + esc2(t.tipo) + '</b>' +
        '<span style="font-weight:600">' + esc2(t.detalle || "") + '</span>' +
        '<span class="sub" style="margin:0">Registrada el ' + esc2(fecha(t.creada)) + '</span></div>' +
        '<div class="samples">' + mesas.map(function (m) {
          var k = clave(m, t);
          var prev = k === config.clave ? { sig: config.sig, samples: samples } : g[k];
          var pr = progreso(m, t);
          var nombres = m.muestras.filter(Boolean).slice(0, 3).join(" · ");
          return '<button type="button" class="sample" data-t="' + esc2(t.id) + '" data-mesa="' + esc2(m.mesa) + '">' +
            '<div class="top"><span class="code">Mesa ' + esc2(m.mesa) + '</span>' + (k === config.clave ? '<span class="pill">Actual</span>' : "") + '</div>' +
            '<div class="val" style="font-size:20px;line-height:1.2">' + (esc2(nombres) || "Cafés sin nombre") + (m.muestras.length > 3 ? "…" : "") + '</div>' +
            '<div class="desc">' + m.muestras.length + ' muestra' + (m.muestras.length > 1 ? "s" : "") + '</div>' +
            '<div class="meta">' + esc2(pr.meta) + '</div></button>';
        }).join("") + '</div></section>';
    }).join("");
  }

  /* Avance de una mesa: sin empezar, criterios que faltan o puntaje */
  function progreso(m, t) {
    var k = clave(m, t), g = ls(K_GUARDADAS) || {};
    var prev = k === config.clave ? { sig: config.sig, samples: samples } : g[k];
    var n = m.muestras.length;
    if (!prev || prev.sig !== firma(m, t) || !prev.samples) return { tipo: "nada", txt: "Sin empezar", meta: "Sin empezar" };
    if (n === 1) {
      var e1 = estadoMuestra(prev.samples[0]);
      e1.meta = e1.tipo === "ok" ? "Evaluada · puntaje " + e1.txt : e1.tipo === "va" ? (e1.txt === "Por confirmar" ? "Completa · falta confirmar" : e1.txt + " criterios · continuar") : "Sin empezar";
      return e1;
    }
    var ok = 0, va = 0;
    prev.samples.slice(0, n).forEach(function (s0) { var e = estadoMuestra(s0); if (e.tipo === "ok") ok++; else if (e.tipo === "va") va++; });
    if (ok === n) return { tipo: "ok", txt: n + "/" + n, meta: "Las " + n + " muestras confirmadas" };
    if (ok || va) return { tipo: "va", txt: ok + "/" + n, meta: ok + " de " + n + " confirmadas · continuar" };
    return { tipo: "nada", txt: "Sin empezar", meta: "Sin empezar" };
  }

  /* Fila de mesas en la evaluación: pasar de una mesa a otra sin perder lo avanzado */
  var fila = document.createElement("div");
  fila.className = "mesas-fila"; fila.setAttribute("role", "tablist"); fila.setAttribute("aria-label", "Mesas de la tarea");
  document.querySelector("#view-detail .detail-bar").after(fila);
  fila.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    if (b.dataset.otras) { elegir = true; pasoTarea = null; route(); return; }
    if (b.dataset.cambiar) { elegir = true; pasoTarea = TAREA ? TAREA.id : null; route(); return; }
    if (b.dataset.muestra !== undefined) { navigate("muestra-" + code(+b.dataset.muestra)); return; }
    var m = buscar(b.dataset.mesa); if (!m || clave(m) === config.clave) return;
    entrar(m, true); irAMesa();
    var act = fila.querySelector(".sel"); if (act) act.scrollIntoView({ inline: "center", block: "nearest" });
  });
  function pintarFila() {
    var det = document.getElementById("view-detail");
    var enDetalle = det && !det.hidden && TAREA;
    if (enDetalle && N_SAMPLES > 1) { // muestras de la mesa abierta
      fila.hidden = false; fila.style.display = "";
      fila.setAttribute("aria-label", "Muestras de la mesa");
      fila.innerHTML = '<button type="button" class="mesa-tab otras" data-cambiar="1"><span class="mt-nom">Mesa ' + esc2(config.mesa) + '</span><span class="mt-est">Cambiar</span></button>' +
        samples.slice(0, N_SAMPLES).map(function (s0, i) {
          var e = estadoMuestra(s0), sel = i === current;
          return '<button type="button" role="tab" aria-selected="' + sel + '" class="mesa-tab ' + e.tipo + (sel ? " sel" : "") + '" data-muestra="' + i + '">' +
            '<span class="mt-nom">Muestra ' + code(i) + '</span><span class="mt-est">' + esc2(e.txt) + '</span></button>';
        }).join("");
      var act = fila.querySelector(".sel"); if (act && act.scrollIntoView) act.scrollIntoView({ inline: "nearest", block: "nearest" });
      return;
    }
    fila.setAttribute("aria-label", "Mesas de la tarea");
    var mostrar = enDetalle && MESAS.length > 1;
    var otras = !ADMIN && ACTIVAS.length > 1;
    fila.hidden = !(mostrar || otras); fila.style.display = fila.hidden ? "none" : "";
    if (fila.hidden) return;
    fila.innerHTML = MESAS.map(function (m) {
      var p = progreso(m), sel = clave(m) === config.clave;
      return '<button type="button" role="tab" aria-selected="' + sel + '" class="mesa-tab ' + p.tipo + (sel ? " sel" : "") + '" data-mesa="' + esc2(m.mesa) + '">' +
        '<span class="mt-nom">Mesa ' + esc2(m.mesa) + '</span><span class="mt-est">' + esc2(p.txt) + '</span></button>';
    }).join("") + (otras ? '<button type="button" class="mesa-tab otras" data-otras="1"><span class="mt-nom">Otras tareas</span><span class="mt-est">Ver todas</span></button>' : "");
  }

  /* Cinta con la tarea en el panel principal */
  var cinta = document.createElement("div");
  cinta.id = "tarea-cinta";
  cinta.style.cssText = "margin-top:10px;display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;font-size:13px;color:var(--muted)";
  document.getElementById("home-sub").after(cinta);
  function pintarCinta() {
    cinta.innerHTML = TAREA
      ? '<span class="pill">' + esc2(TAREA.tipo) + '</span><b style="color:var(--ink)">' + esc2(TAREA.detalle || "") + '</b>' +
        '<span class="tag escala">' + FORMATOS[escalaDe(TAREA) === 15 ? "15" : "9"] + '</span>' +
        '<span>Registrada el ' + esc2(fecha(TAREA.creada)) + '</span>' +
        (ADMIN && !TAREA.activa ? '<span class="tag">NO ACTIVA · los catadores no la ven</span>' : "")
      : "";
  }

  var sinTarea = function () { return !ADMIN && !totalMesas(); };
  var rutaOriginal = route;
  route = function () {
    pintarCinta();
    var otras = ["view-config", "view-home", "view-detail"];
    if (sinTarea() || elegir) {
      otras.forEach(function (id) { document.getElementById(id).hidden = true; });
      espera.hidden = !sinTarea(); vista.hidden = sinTarea();
      if (sinTarea()) document.title = "Sin tareas activas · Panel CVA"; else { pintarLista(); document.title = "Elige tu mesa · Panel CVA"; }
      window.scrollTo(0, 0);
      return;
    }
    vista.hidden = true; espera.hidden = true;
    if (!ADMIN) {
      var h = ""; try { h = location.hash; } catch (e) {}
      if (view === "configurar" || (!view && h === "#configurar")) {
        view = "inicio";
        try { history.replaceState(null, "", "#inicio"); } catch (e) {}
      }
    }
    rutaOriginal();
    pintarFila();
  };
  window.cvaPintarFila = pintarFila;

  /* Botón "Cambiar mesa" en el panel */
  var cambiar = document.createElement("button");
  cambiar.type = "button"; cambiar.textContent = "Cambiar mesa";
  cambiar.addEventListener("click", function () { elegir = true; pasoTarea = TAREA ? TAREA.id : null; route(); });
  var openCfg = document.getElementById("open-cfg");
  openCfg.after(cambiar);
  function actualizarCambiar() { var no = (ADMIN ? MESAS.length : totalMesas()) < 2; cambiar.hidden = no; cambiar.style.display = no ? "none" : ""; }
  actualizarCambiar();

  /* ---------- Mesa inicial ---------- */
  function mesaInicial() {
    if (ADMIN) {
      var ult = String(ls(K_ACTUAL) || "");
      var um = TAREA && ult.indexOf(TAREA.id + "|") === 0 ? buscar(ult.slice(TAREA.id.length + 1)) : null;
      return um || MESAS[0] || null;
    }
    // Catador: link directo, luego la última mesa usada, luego la única que haya.
    var q = {}; try { var u = new URLSearchParams(location.search); q.t = u.get("tarea"); q.m = u.get("mesa"); } catch (e) {}
    var pares = [];
    ACTIVAS.forEach(function (t) { mesasDe(t).forEach(function (m) { pares.push({ t: t, m: m }); }); });
    var elegido = null;
    if (q.m) {
      var c = pares.filter(function (p) { return p.m.mesa === q.m.trim() && (!q.t || p.t.id === q.t); });
      if (c.length === 1) elegido = c[0];
    }
    if (!elegido) {
      var ult2 = String(ls(K_ACTUAL) || "");
      elegido = pares.filter(function (p) { return clave(p.m, p.t) === ult2; })[0] || null;
    }
    if (!elegido && pares.length === 1) elegido = pares[0];
    if (elegido) usarTarea(elegido.t);
    return elegido ? buscar(elegido.m.mesa) : null;
  }

  if (ADMIN) {
    var ini = mesaInicial();
    if (ini) entrar(ini, true); else salirDeMesa();
    prepararAdmin();
  } else {
    openCfg.hidden = true; openCfg.style.display = "none";
    if (!sinTarea()) {
      var h1 = "", q1 = null; try { h1 = location.hash; q1 = new URLSearchParams(location.search).get("mesa"); } catch (e) {}
      var m0 = (q1 || /^#muestra-/.test(h1)) ? mesaInicial() : null;
      if (m0) {
        entrar(m0, true);
        var h0 = ""; try { h0 = location.hash; } catch (e) {}
        if (!/^#muestra-/.test(h0)) { try { history.replaceState(null, "", "#muestra-001"); } catch (e) {} }
      } else {
        elegir = true; pasoTarea = null;
        var qt = null; try { qt = new URLSearchParams(location.search).get("tarea"); } catch (e) {}
        if (qt && buscarTarea(qt)) pasoTarea = qt; // enlace del admin "Catar": abre las mesas de esa tarea
      }
    }
  }

  /* ---------- Admin: tareas y mesas ---------- */
  function prepararAdmin() {
    var editando = MESAS.length ? config.mesa : null; // número original de la mesa en edición (null = nueva)
    openCfg.textContent = "Creación de tareas (admin)";
    document.querySelector("#view-config h1").textContent = "Creación de tareas (admin)";
    document.querySelector("#view-config .brand p").textContent =
      "Crea una tarea, arma sus mesas y actívala. Los catadores solo ven las tareas activas.";
    var form = document.getElementById("cfg-form");
    // El formulario original (varias muestras por mesa) se oculta: cada mesa tiene un solo café.
    Array.prototype.forEach.call(form.children, function (el) { el.hidden = true; el.style.display = "none"; });

    /* Tarjeta de tareas */
    var tarjeta = document.createElement("section");
    tarjeta.className = "card";
    tarjeta.innerHTML =
      '<div class="rank-head" style="margin-bottom:4px"><h2 style="margin:0">Tareas</h2>' +
      '<a href="admin.php?salir=1" style="font-size:13px;color:var(--muted)">Cerrar sesión de admin</a></div>' +
      '<p class="sub">La fecha y hora de registro se guardan automáticamente al crear la tarea.</p>' +
      '<div class="cfg-fields" style="align-items:end">' +
      '  <div class="field"><label for="t-tipo">Tipo de tarea</label><select id="t-tipo" style="font:15px var(--body);padding:9px 11px;border-radius:6px;border:1px solid var(--line);background:var(--surface);color:var(--ink)">' +
      TIPOS.map(function (t) { return '<option>' + t + '</option>'; }).join("") + '</select></div>' +
      '  <div class="field"><label for="t-formato">Formato de evaluación</label><select id="t-formato" style="font:15px var(--body);padding:9px 11px;border-radius:6px;border:1px solid var(--line);background:var(--surface);color:var(--ink)">' +
      '<option value="9">SCA Score Calculator (1–9)</option><option value="15">Descriptive Form (1–15)</option></select>' +
      '<small id="t-formato-ayuda">' + FORMATOS["9"] + '. Se elige al crear la tarea y no cambia después.</small></div>' +
      '  <div class="field"><label for="t-detalle">Descripción</label><input id="t-detalle" type="text" maxlength="120" placeholder="Ej. Catación de lotes de Jaén"><small id="t-ayuda">Opcional. Obligatoria si eliges OTRO.</small></div>' +
      '</div><div class="presets"><button type="button" class="primary" id="t-crear">Crear tarea</button></div>' +
      '<div class="tablewrap" style="margin-top:14px"><table><thead><tr><th>Tarea</th><th style="text-align:left">Registrada</th><th style="text-align:left">Mesas</th><th style="text-align:left">Estado</th><th style="text-align:left">Acciones</th></tr></thead><tbody id="t-lista"></tbody></table></div>';
    form.prepend(tarjeta);
    document.getElementById("t-formato").addEventListener("change", function () {
      document.getElementById("t-formato-ayuda").textContent = FORMATOS[this.value] + ". Se elige al crear la tarea y no cambia después.";
    });
    document.getElementById("t-tipo").addEventListener("change", function () {
      document.getElementById("t-ayuda").textContent = this.value === "OTRO" ? "Obligatoria: escribe de qué se trata." : "Opcional. Obligatoria si eliges OTRO.";
    });

    /* Tarjeta de mesas de la tarea seleccionada */
    var barra = document.createElement("section");
    barra.className = "card";
    barra.innerHTML = '<h2 id="adm-titulo">Mesas de la tarea</h2><p class="sub" id="adm-sub"></p>' +
      '<div class="presets" id="adm-mesas" style="margin-top:0"></div>' +
      '<div class="presets"><button type="button" id="adm-nueva">+ Nueva mesa</button>' +
      '<button type="button" class="danger" id="adm-borrar">Eliminar esta mesa</button></div>' +
      '<div class="bloque"><p class="bloque-tit">Crear varias mesas a la vez</p>' +
      '<div class="bloque-fila"><label>Desde <input id="b-desde" type="number" min="1" max="999" value="1"></label>' +
      '<label>Hasta <input id="b-hasta" type="number" min="1" max="999" value="10"></label>' +
      '<label>Muestras por mesa <input id="b-muestras" type="number" min="1" max="20" value="1"></label>' +
      '<label>Tazas <input id="b-tazas" type="number" min="1" max="10" value="5"></label>' +
      '<button type="button" class="primary" id="b-crear">Crear mesas</button></div>' +
      '<p class="sub" style="margin:6px 0 0">Se crean las que falten (máximo 100 por tarea). Luego escribe el café de cada una.</p></div>';
    tarjeta.after(barra);

    /* Tarjeta con los datos de la mesa: número y sus muestras (café y tazas de cada una) */
    var mcard = document.createElement("section");
    mcard.className = "card";
    mcard.innerHTML = '<h2 id="m-titulo">Datos de la mesa</h2>' +
      '<p class="sub">Una mesa puede tener de 1 a 20 muestras. Cada muestra es un café con su número de tazas.</p>' +
      '<div class="cfg-fields">' +
      '<div class="field"><label for="m-num">Número de mesa</label><input id="m-num" type="text" inputmode="numeric" maxlength="12" placeholder="Ej. 3"><small>Obligatorio.</small></div>' +
      '<div class="field"><label for="m-nmu">Número de muestras</label><div class="stepper">' +
      '<button type="button" id="m-menos" aria-label="Quitar una muestra">−</button>' +
      '<input id="m-nmu" type="number" min="1" max="20" step="1" value="1">' +
      '<button type="button" id="m-mas" aria-label="Agregar una muestra">+</button></div><small>De 1 a 20 muestras.</small></div>' +
      '<div class="field"><label for="m-tazas">Tazas por muestra</label><input id="m-tazas" type="number" min="1" max="10" step="1" value="5">' +
      '<small>Valor para las muestras nuevas; puedes cambiarlo en cada una.</small></div>' +
      '</div><div class="m-muestras" id="m-filas"></div>' +
      '<div class="cfg-actions"><p class="hint" id="m-hint"></p>' +
      '<button type="button" class="primary" id="m-guardar">Guardar y publicar mesa</button></div>';
    barra.after(mcard);

    /* Tarjeta de resultados: lo que registraron los catadores en esta tarea */
    var rcard = document.createElement("section");
    rcard.className = "card"; rcard.id = "res-card";
    rcard.innerHTML = '<div class="rank-head"><h2 style="margin:0" id="res-tit">Resultados</h2><div class="btns">' +
      '<button type="button" id="res-act">Actualizar</button><a class="btn primary" id="res-rep" href="#" target="_blank" rel="noopener">Exportar reporte (PDF)</a><a class="btn primary" id="res-csv" href="#">Descargar para Excel</a></div></div>' +
      '<p class="sub" id="res-sub">Evaluaciones guardadas por los catadores.</p><div class="tablewrap" id="res-tabla"></div>';
    mcard.after(rcard);
    function cargarResultados() {
      if (!TAREA) return;
      document.getElementById("res-tit").textContent = "Resultados · " + titulo(TAREA);
      document.getElementById("res-csv").href = "resultados.php?csv=1&tarea=" + encodeURIComponent(TAREA.id);
      var esEval = true, rep = document.getElementById("res-rep"); // el reporte PDF está en todas las tareas
      rep.hidden = !esEval; rep.style.display = esEval ? "" : "none";
      rep.href = "reporte.php?pdf=1&tarea=" + encodeURIComponent(TAREA.id);
      fetch("resultados.php?tarea=" + encodeURIComponent(TAREA.id), { credentials: "same-origin", cache: "no-store" })
        .then(function (r) { return r.json(); })
        .then(function (res) {
          var filas = res.resultados || [];
          var completas = filas.filter(function (f) { return f.completa; }).length;
          document.getElementById("res-sub").textContent = filas.length
            ? filas.length + " evaluación(es) · " + completas + " completa(s). Se actualiza cada 30 segundos."
            : "Todavía no hay evaluaciones guardadas en esta tarea.";
          document.getElementById("res-tabla").innerHTML = filas.length ? '<table><thead><tr><th>Mesa</th><th>Muestra</th><th style="text-align:left">Café</th><th style="text-align:left">Evaluador</th><th>Puntaje</th><th>NU</th><th>DEF</th><th style="text-align:left">Estado</th><th style="text-align:left">Actualizado</th>' + (esEval ? '<th></th>' : '') + '</tr></thead><tbody>' +
            filas.map(function (f) {
              var falta = f.r.filter(function (v) { return v === null; }).length;
              return '<tr><td class="mono"><b>' + esc2(f.mesa) + '</b></td><td class="mono">' + esc2(f.muestra || "001") + '</td><td style="text-align:left">' + esc2(f.cafe || "—") + '</td><td style="text-align:left">' + esc2(f.nombre) + '</td>' +
                '<td class="mono"><b>' + (f.puntaje === null ? "—" : Number(f.puntaje).toFixed(2)) + '</b></td><td class="mono">' + f.no_uniformes + '</td><td class="mono">' + f.defectuosas + '</td>' +
                '<td style="text-align:left">' + (f.completa ? '<span class="pill">Completa</span>' : '<span class="tag">Faltan ' + falta + '</span>') + '</td>' +
                '<td style="text-align:left">' + esc2(fecha(f.actualizado)) + '</td>' +
                (esEval ? '<td><a href="reporte.php?pdf=1&tarea=' + encodeURIComponent(TAREA.id) + '&mesa=' + encodeURIComponent(f.mesa) + '&im=' + (f.im || 0) + '" target="_blank" rel="noopener">PDF</a></td>' : '') + '</tr>';
            }).join("") + '</tbody></table>' : "";
        }).catch(function () { document.getElementById("res-sub").textContent = "No se pudieron cargar los resultados."; });
    }
    document.getElementById("res-act").addEventListener("click", cargarResultados);
    setInterval(function () { var v = document.getElementById("view-config"); if (v && !v.hidden && !document.hidden) cargarResultados(); }, 30000);
    var mTazas = document.getElementById("m-tazas"), mNmu = document.getElementById("m-nmu"), mFilas = document.getElementById("m-filas");
    function tazasForm(v) { v = parseInt(v, 10); return isNaN(v) ? 5 : Math.min(10, Math.max(1, v)); }
    function nmuForm(v) { v = parseInt(v, 10); return isNaN(v) ? 1 : Math.min(20, Math.max(1, v)); }
    function leerFilas() {
      return Array.prototype.map.call(mFilas.querySelectorAll(".m-fila"), function (f) {
        return { cafe: f.querySelector(".m-cafe").value.trim(), tazas: tazasForm(f.querySelector(".m-tz").value) };
      });
    }
    function pintarFilas(datos) {
      mFilas.innerHTML = datos.map(function (d, i) {
        return '<div class="m-fila"><span class="m-cod">' + code(i) + '</span>' +
          '<input class="m-cafe" type="text" maxlength="80" placeholder="Café de la muestra ' + code(i) + '" aria-label="Café de la muestra ' + code(i) + '" value="' + esc2(d.cafe) + '">' +
          '<label class="m-tzl">Tazas <input class="m-tz" type="number" min="1" max="10" value="' + d.tazas + '" aria-label="Tazas de la muestra ' + code(i) + '"></label></div>';
      }).join("");
    }
    function cambiarNumero(n) {
      n = nmuForm(n); mNmu.value = n;
      var d = leerFilas();
      while (d.length < n) d.push({ cafe: "", tazas: tazasForm(mTazas.value) });
      d.length = n; pintarFilas(d);
    }
    document.getElementById("m-menos").addEventListener("click", function () { cambiarNumero(nmuForm(mNmu.value) - 1); });
    document.getElementById("m-mas").addEventListener("click", function () { cambiarNumero(nmuForm(mNmu.value) + 1); });
    mNmu.addEventListener("change", function () { cambiarNumero(mNmu.value); });
    mTazas.addEventListener("change", function () { mTazas.value = tazasForm(mTazas.value); });
    function llenarForm(m) {
      document.getElementById("m-num").value = m ? m.mesa : "";
      mNmu.value = m ? m.muestras.length : 1;
      mTazas.value = m ? m.tazas[0] : 5;
      pintarFilas(m ? m.muestras.map(function (c, i) { return { cafe: c, tazas: m.tazas[i] }; }) : [{ cafe: "", tazas: 5 }]);
      document.getElementById("m-titulo").textContent = m ? "Datos de la mesa " + m.mesa : "Nueva mesa";
      document.getElementById("m-hint").textContent = "";
    }

    function pintarTareas() {
      document.getElementById("t-lista").innerHTML = TAREAS.length ? TAREAS.map(function (t) {
        var sel = TAREA && t.id === TAREA.id;
        var n = (t.mesas || []).length;
        return '<tr' + (sel ? ' class="avg"' : "") + '><td><b>' + esc2(t.tipo) + '</b> <span class="tag escala">' + FORMATOS[escalaDe(t) === 15 ? "15" : "9"] + '</span>' + (t.detalle ? '<br><span style="color:var(--muted);white-space:normal">' + esc2(t.detalle) + '</span>' : "") + '</td>' +
          '<td style="text-align:left">' + esc2(fecha(t.creada)) + '</td>' +
          '<td style="text-align:left">' + n + '</td>' +
          '<td style="text-align:left">' + (t.activa ? '<span class="pill">Activa</span>' : '<span style="color:var(--muted)">Inactiva</span>') + '</td>' +
          '<td style="text-align:left"><div class="btns" style="display:flex;gap:6px;flex-wrap:wrap">' +
          (sel ? '<button type="button" disabled>Editando</button>' : '<button type="button" data-t-sel="' + t.id + '">Editar mesas</button>') +
          '<a class="btn" href="reporte.php?pdf=1&tarea=' + encodeURIComponent(t.id) + '" target="_blank" rel="noopener" title="Descargar el reporte de todas las muestras">Reporte PDF</a>' +
          (t.activa ? '<a class="btn" href="./?tarea=' + encodeURIComponent(t.id) + '" title="Calificar esta tarea como evaluador">Catar</a>' : '') +
          (t.activa ? '<button type="button" data-t-off="' + t.id + '">Desactivar</button>' : '<button type="button" class="primary" data-t-on="' + t.id + '">Activar</button>') +
          '<button type="button" class="danger" data-t-del="' + t.id + '">Eliminar</button></div></td></tr>';
      }).join("") : '<tr><td colspan="5" style="color:var(--muted)">Todavía no hay tareas. Crea la primera arriba.</td></tr>';
      // armar confirmación de dos clics en los botones Eliminar
      Array.prototype.forEach.call(document.querySelectorAll("[data-t-del]"), function (b) {
        armButton(b, "Eliminar", function () { borrarTarea(b.dataset.tDel); });
      });
    }
    function pintarBarra() {
      var hay = !!TAREA;
      [barra, mcard, rcard].forEach(function (el) { el.hidden = !hay; el.style.display = hay ? "" : "none"; });
      if (!hay) return;
      document.getElementById("adm-titulo").textContent = "Mesas de la tarea: " + titulo(TAREA);
      document.getElementById("adm-mesas").innerHTML = MESAS.length ? MESAS.map(function (m) {
        var sel = m.mesa === editando;
        return '<button type="button" data-editar="' + esc2(m.mesa) + '"' + (sel ? ' class="primary" aria-pressed="true"' : "") + '>Mesa ' + esc2(m.mesa) + ' · ' + m.muestras.length + ' muestra' + (m.muestras.length > 1 ? "s" : "") + '</button>';
      }).join("") : '<span class="sub" style="margin:0">Esta tarea aún no tiene mesas. Llena los datos de abajo y pulsa Guardar y publicar mesa.</span>';
      document.getElementById("adm-sub").textContent = editando === null
        ? "Creando una mesa nueva en esta tarea."
        : "Editando la mesa " + editando + ". Elige otra para cambiarla o crea una nueva.";
      var borrar = document.getElementById("adm-borrar");
      borrar.hidden = editando === null; borrar.style.display = editando === null ? "none" : "";
    }
    var ultimaTarea = null;
    function pintarTodo() {
      pintarTareas(); pintarBarra(); pintarCinta(); actualizarCambiar();
      if (TAREA && TAREA.id !== ultimaTarea) { ultimaTarea = TAREA.id; cargarResultados(); }
    }

    function nuevaMesa() { editando = null; llenarForm(null); }
    function seleccionarTarea(t) {
      guardarActual(); config.clave = null;
      usarTarea(t);
      if (MESAS.length) { entrar(MESAS[0], true); editando = MESAS[0].mesa; llenarForm(MESAS[0]); } else nuevaMesa();
      pintarTodo();
    }
    function aplicarRespuesta(res) {
      TAREAS = res.tareas || [];
      var t = TAREA ? buscarTarea(TAREA.id) : null;
      TAREA = t; MESAS = t ? (t.mesas || []).map(norm) : [];
    }

    /* Acciones de tareas */
    document.getElementById("t-crear").addEventListener("click", function () {
      var tipo = document.getElementById("t-tipo").value, det = document.getElementById("t-detalle").value.trim();
      if (tipo === "OTRO" && !det) { aviso("Para el tipo OTRO escribe la descripción de la tarea.", false); document.getElementById("t-detalle").focus(); return; }
      enviar({ accion: "crear", tipo: tipo, detalle: det, formato: document.getElementById("t-formato").value }, function (res) {
        TAREAS = res.tareas || [];
        document.getElementById("t-detalle").value = "";
        seleccionarTarea(buscarTarea(res.id));
        aviso("Tarea " + titulo(TAREA) + " creada el " + fecha(TAREA.creada) + ". Ahora agrega sus mesas y actívala.", true);
      });
    });
    document.getElementById("t-lista").addEventListener("click", function (e) {
      var b = e.target.closest("button"); if (!b || b.disabled) return;
      if (b.dataset.tSel) seleccionarTarea(buscarTarea(b.dataset.tSel));
      else if (b.dataset.tOn) enviar({ accion: "activar", id: b.dataset.tOn }, function (res) {
        aplicarRespuesta(res); pintarTodo();
        aviso("Tarea " + titulo(buscarTarea(b.dataset.tOn)) + " activada. Los catadores ya pueden verla.", true);
      });
      else if (b.dataset.tOff) enviar({ accion: "desactivar", id: b.dataset.tOff }, function (res) {
        aplicarRespuesta(res); pintarTodo();
        aviso("Tarea " + titulo(buscarTarea(b.dataset.tOff)) + " desactivada. Los catadores ya no la ven.", true);
      });
    });
    function borrarTarea(id) {
      var t = buscarTarea(id); if (!t) return;
      enviar({ accion: "eliminar", id: id }, function (res) {
        var g = ls(K_GUARDADAS) || {};
        Object.keys(g).forEach(function (k) { if (k.indexOf(id + "|") === 0) delete g[k]; });
        ls(K_GUARDADAS, g);
        var eraActual = TAREA && TAREA.id === id;
        TAREAS = res.tareas || [];
        if (eraActual) { config.clave = null; config.mesa = ""; seleccionarTarea(TAREAS.filter(function (x) { return x.activa; })[0] || TAREAS[0] || null); }
        else pintarTodo();
        aviso("Tarea " + titulo(t) + " eliminada.", true);
      });
    }

    /* Acciones de mesas (dentro de la tarea seleccionada) */
    document.getElementById("adm-mesas").addEventListener("click", function (e) {
      var b = e.target.closest("[data-editar]"); if (!b) return;
      var m = buscar(b.dataset.editar); if (!m) return;
      entrar(m, true); editando = m.mesa; llenarForm(m); pintarBarra();
    });
    document.getElementById("b-crear").addEventListener("click", function () {
      if (!TAREA) return;
      var d = parseInt(document.getElementById("b-desde").value, 10), h = parseInt(document.getElementById("b-hasta").value, 10);
      var tz = tazasForm(document.getElementById("b-tazas").value);
      var nm = Math.min(20, Math.max(1, parseInt(document.getElementById("b-muestras").value, 10) || 1));
      document.getElementById("b-muestras").value = nm; // máximo 20 muestras por mesa
      if (isNaN(d) || isNaN(h) || d < 1 || h < d) { aviso("Revisa los números: 'Desde' debe ser menor o igual que 'Hasta'.", false); return; }
      var nueva = MESAS.slice(), creadas = 0;
      for (var n = d; n <= h; n++) {
        if (nueva.some(function (x) { return x.mesa === String(n); })) continue;
        nueva.push(norm({ mesa: String(n), muestras: Array(nm).fill(""), tazas: tz })); creadas++;
      }
      if (!creadas) { aviso("Esas mesas ya existen en la tarea.", false); return; }
      if (nueva.length > 100) { aviso("Una tarea puede tener hasta 100 mesas. Con este rango serían " + nueva.length + ".", false); return; }
      nueva.sort(function (a, b) { return a.mesa.localeCompare(b.mesa, "es", { numeric: true }); });
      enviar({ accion: "mesas", id: TAREA.id, mesas: nueva }, function (res) {
        aplicarRespuesta(res);
        if (editando === null && MESAS.length) { entrar(MESAS[0], true); editando = MESAS[0].mesa; llenarForm(MESAS[0]); }
        pintarTodo();
        aviso(creadas + " mesa(s) creadas (" + d + " a " + h + "). Ahora escribe el café de cada una.", true);
      });
    });
    document.getElementById("adm-nueva").addEventListener("click", function () { nuevaMesa(); pintarBarra(); document.getElementById("m-num").focus(); });
    armButton(document.getElementById("adm-borrar"), "Eliminar esta mesa", function () {
      if (editando === null || !TAREA) return;
      var borrada = editando;
      var resto = MESAS.filter(function (m) { return m.mesa !== borrada; });
      enviar({ accion: "mesas", id: TAREA.id, mesas: resto }, function (res) {
        var g = ls(K_GUARDADAS) || {}; delete g[TAREA.id + "|" + borrada]; ls(K_GUARDADAS, g);
        aplicarRespuesta(res); config.clave = null;
        if (MESAS.length) { entrar(MESAS[0], true); editando = MESAS[0].mesa; llenarForm(MESAS[0]); } else nuevaMesa();
        pintarTodo();
        aviso("Mesa " + borrada + " eliminada.", true);
      });
    });

    document.getElementById("m-guardar").addEventListener("click", function () {
      if (!TAREA) return;
      var num = document.getElementById("m-num").value.trim();
      var hint = document.getElementById("m-hint");
      if (!num) { hint.textContent = "Escribe el número de mesa."; document.getElementById("m-num").focus(); return; }
      var filasM = leerFilas();
      var m = norm({ mesa: num, muestras: filasM.map(function (f) { return f.cafe; }), tazas: filasM.map(function (f) { return f.tazas; }) });
      var choca = MESAS.some(function (x) { return x.mesa === m.mesa && x.mesa !== editando; });
      if (choca) { aviso("Ya existe la mesa " + m.mesa + " en esta tarea. Usa otro número o edita esa mesa.", false); return; }
      var nueva = MESAS.slice(), i = editando === null ? -1 : nueva.findIndex(function (x) { return x.mesa === editando; });
      if (i >= 0) nueva[i] = m; else nueva.push(m);
      nueva.sort(function (a, b) { return a.mesa.localeCompare(b.mesa, "es", { numeric: true }); });
      enviar({ accion: "mesas", id: TAREA.id, mesas: nueva }, function (res) {
        aplicarRespuesta(res);
        editando = m.mesa;
        var guardada = buscar(m.mesa);
        if (guardada) { entrar(guardada, true); llenarForm(guardada); }
        pintarTodo();
        aviso("Mesa " + m.mesa + " guardada en " + titulo(TAREA) + (TAREA.activa ? ". Los catadores la ven al recargar." : ". Activa la tarea para que los catadores la vean."), true);
      });
    });

    if (editando !== null && buscar(editando)) llenarForm(buscar(editando)); else nuevaMesa();
    pintarTodo();
  }

  function enviar(datos, listo) {
    fetch("guardar.php", {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CVA-Token": ADMIN.token },
      body: JSON.stringify(datos)
    }).then(function (r) { return r.json().catch(function () { return { ok: false, error: "Respuesta inválida del servidor" }; }); })
      .then(function (res) { if (res.ok) listo(res); else aviso("No se guardó: " + (res.error || "error desconocido"), false); })
      .catch(function () { aviso("No se guardó: sin conexión con el servidor.", false); });
  }

  function aviso(texto, ok) {
    var d = document.getElementById("cva-aviso");
    if (!d) {
      d = document.createElement("div");
      d.id = "cva-aviso";
      d.setAttribute("role", "status");
      d.style.cssText = "position:fixed;left:50%;bottom:20px;transform:translateX(-50%);max-width:92vw;padding:10px 16px;border-radius:8px;font-size:14px;z-index:99;box-shadow:0 4px 16px rgba(0,0,0,.15);color:#fff";
      document.body.append(d);
    }
    d.style.background = ok ? "#1f6b52" : "#a3342b";
    d.textContent = texto;
    clearTimeout(d._t); d._t = setTimeout(function () { d.remove(); }, 6000);
  }

  /* ---------- Panel: resumen de TODAS las muestras (mesas) de la tarea ---------- */
  var cacheAdmin = { id: null, t: 0, filas: [] };
  function datosResumen() {
    var g = ls(K_GUARDADAS) || {};
    var lista = [];
    MESAS.forEach(function (m) { m.muestras.forEach(function (_, im) { lista.push({ m: m, im: im }); }); });
    return lista.map(function (par) {
      var m = par.m, im = par.im;
      var it = { mesa: m.mesa, im: im, cod: code(im), cafe: m.muestras[im] || "", tazas: m.tazas[im], r: null, u: 0, d: 0, score: null, n: 0, desc: null };
      if (ADMIN) { // promedio de las evaluaciones completas de todos los catadores
        var deEsta = function (f) { return f.mesa === m.mesa && (f.im || 0) === im; };
        var fs = cacheAdmin.filas.filter(function (f) { return deEsta(f) && f.completa; });
        it.n = fs.length;
        if (fs.length) {
          it.r = CRITERIA.map(function (_, i) { return fs.reduce(function (a, f) { return a + f.r[i]; }, 0) / fs.length; });
          it.u = fs.reduce(function (a, f) { return a + f.no_uniformes; }, 0) / fs.length;
          it.d = fs.reduce(function (a, f) { return a + f.defectuosas; }, 0) / fs.length;
          it.score = fs.reduce(function (a, f) { return a + Number(f.puntaje); }, 0) / fs.length;
        }
        it.pend = cacheAdmin.filas.filter(function (f) { return deEsta(f) && !f.completa; }).length;
      } else { // lo que calificó este catador
        var k = clave(m), prev = k === config.clave ? { sig: config.sig, samples: samples } : g[k];
        var s0 = prev && prev.sig === firma(m) && prev.samples ? prev.samples[im] : null;
        var res = s0 && s0.cups && s0.cups.length ? result(s0) : null;
        if (res) { it.r = s0.ev && s0.ev.r.every(function (v) { return v >= 1; }) ? s0.ev.r.slice() : res.r; it.u = res.u; it.d = res.d; it.score = res.score; it.n = 1; it.desc = s0.ev ? s0.ev.d : null; }
        it.faltan = s0 && s0.ev && !res ? s0.ev.r.filter(function (v) { return !(v >= 1); }).length : null;
      }
      return it;
    });
  }
  function cargarAdmin(forzar) {
    if (!ADMIN || !TAREA) return;
    if (!forzar && cacheAdmin.id === TAREA.id && Date.now() - cacheAdmin.t < 20000) return;
    var id = TAREA.id;
    fetch("resultados.php?tarea=" + encodeURIComponent(id), { credentials: "same-origin", cache: "no-store" })
      .then(function (r) { return r.json(); })
      .then(function (res) {
        cacheAdmin = { id: id, t: Date.now(), filas: res.resultados || [] };
        var h = document.getElementById("view-home"); if (h && !h.hidden && TAREA && TAREA.id === id) renderResumen();
      }).catch(function () {});
  }
  function renderResumen() {
    if (!TAREA) { renderHomeOriginal(); return; }
    cargarAdmin(false);
    var L = datosResumen(), hechas = L.filter(function (x) { return x.score !== null; });
    var f2 = function (n) { return fmt(n, 2); };
    document.getElementById("mesa-label").textContent = MESAS.length + " mesa" + (MESAS.length === 1 ? "" : "s");
    document.getElementById("mesa-count").textContent = hechas.length + " de " + L.length + " muestra" + (L.length === 1 ? "" : "s") + " evaluada" + (L.length === 1 ? "" : "s") +
      (ADMIN ? " · promedio de todos los catadores" : " · tus evaluaciones");
    document.getElementById("home-sub").textContent = ADMIN
      ? "Resumen de todas las muestras de la tarea con lo que registraron los catadores."
      : "Resumen de todas las muestras de la tarea que calificaste.";
    var best = hechas.slice().sort(function (a, b) { return b.score - a.score; })[0];
    var worst = hechas.slice().sort(function (a, b) { return a.score - b.score; })[0];
    var prom = hechas.length ? hechas.reduce(function (a, x) { return a + x.score; }, 0) / hechas.length : null;
    var evals = ADMIN ? cacheAdmin.filas.filter(function (f) { return f.completa; }).length : hechas.length;
    var nombre = function (x) { return "Mesa " + esc2(x.mesa) + " · " + x.cod + (x.cafe ? " · " + esc2(x.cafe) : ""); };
    document.getElementById("summary").innerHTML =
      '<div class="stat"><small>Muestras evaluadas</small><b>' + hechas.length + '/' + L.length + '</b><span>' + (ADMIN ? evals + " evaluación(es) completas" : "de la tarea") + '</span></div>' +
      '<div class="stat"><small>Puntaje promedio</small><b>' + (prom === null ? "—" : f2(prom)) + '</b><span>de las muestras evaluadas</span></div>' +
      '<div class="stat"><small>Mejor muestra</small><b>' + (best ? f2(best.score) : "—") + '</b><span>' + (best ? nombre(best) : "Sin datos") + '</span></div>' +
      '<div class="stat"><small>Puntaje más bajo</small><b>' + (worst ? f2(worst.score) : "—") + '</b><span>' + (worst ? nombre(worst) : "Sin datos") + '</span></div>' +
      '<div class="stat"><small>85 o más</small><b>' + hechas.filter(function (x) { return x.score >= 85; }).length + '</b><span>muestras</span></div>';
    document.getElementById("samples").innerHTML = L.map(function (x) {
      var estado = x.score !== null ? "" : ADMIN ? (x.pend ? x.pend + " en proceso" : "Sin evaluaciones") : (x.faltan ? "Faltan " + x.faltan + " criterios" : "Sin empezar");
      if (x.score === null) return '<button type="button" class="sample pending" data-resumen="' + esc2(x.mesa) + '" data-im="' + x.im + '">' +
        '<div class="top"><span class="code">Mesa ' + esc2(x.mesa) + ' · ' + x.cod + '<em>' + x.tazas + ' tazas</em></span></div>' +
        '<div class="desc">' + (esc2(x.cafe) || "Café sin nombre") + '</div><div class="val">' + estado + '</div>' +
        '<div class="meta">' + (ADMIN ? "Aún sin evaluaciones completas" : "Toca para calificar") + '</div></button>';
      var b = band(x.score), mn = Math.min.apply(null, x.r);
      return '<button type="button" class="sample" data-resumen="' + esc2(x.mesa) + '" data-im="' + x.im + '">' +
        '<div class="top"><span class="code">Mesa ' + esc2(x.mesa) + ' · ' + x.cod + '<em>' + (ADMIN ? x.n + " catador" + (x.n === 1 ? "" : "es") : x.tazas + " tazas") + '</em></span><span class="pill ' + (b.low ? "low" : "") + '">' + (b.t.split(" · ")[1] || b.t) + '</span></div>' +
        '<div class="desc">' + (esc2(x.cafe) || "Café sin nombre") + '</div><div class="val">' + f2(x.score) + '</div>' +
        '<div><div class="spark" aria-hidden="true">' + x.r.map(function (v) { return '<i class="' + (v === mn && mn < Math.max.apply(null, x.r) ? "lo" : "") + '" style="height:' + (v / escalaDe(TAREA) * 100) + '%"></i>'; }).join("") + '</div>' +
        '<div class="spark-lbl" aria-hidden="true">' + CRITERIA.map(function (c) { return '<span>' + c.ab + '</span>'; }).join("") + '</div></div>' +
        '<div class="meta">' + (x.u || x.d ? (x.u ? '<span class="tag">NU ' + fmtR(+x.u.toFixed(2)) + '</span>' : "") + (x.d ? '<span class="tag">DEF ' + fmtR(+x.d.toFixed(2)) + '</span>' : "") : "Sin deducciones") + '</div></button>';
    }).join("");
    var orden = L.slice().sort(function (a, b) {
      if (a.score !== null && b.score !== null) return b.score - a.score;
      if (a.score !== null) return -1; if (b.score !== null) return 1;
      return a.mesa.localeCompare(b.mesa, "es", { numeric: true }) || a.im - b.im;
    });
    var pos = 0;
    document.getElementById("rank").innerHTML = '<table><thead><tr><th>#</th><th>Mesa</th><th>Muestra</th><th>Café</th>' + (ADMIN ? '<th>Catadores</th>' : "") +
      CRITERIA.map(function (c) { return '<th title="' + c.es + '">' + c.sh + '</th>'; }).join("") + '<th>NU</th><th>DEF</th><th>Puntaje</th></tr></thead><tbody>' +
      orden.map(function (x) {
        if (x.score === null) return '<tr class="click pend" data-resumen="' + esc2(x.mesa) + '" data-im="' + x.im + '"><td>—</td><td>' + esc2(x.mesa) + '</td><td>' + x.cod + '</td><td>' + esc2(x.cafe) + '</td>' + (ADMIN ? '<td class="mono">0</td>' : "") +
          CRITERIA.map(function () { return '<td class="mono">—</td>'; }).join("") + '<td>—</td><td>—</td><td>Sin evaluar</td></tr>';
        pos++;
        return '<tr class="click" data-resumen="' + esc2(x.mesa) + '" data-im="' + x.im + '"><td class="mono">' + pos + '</td><td><b>' + esc2(x.mesa) + '</b></td><td>' + x.cod + '</td><td>' + esc2(x.cafe) + '</td>' + (ADMIN ? '<td class="mono">' + x.n + '</td>' : "") +
          x.r.map(function (v) { return '<td class="mono">' + fmtR(+v.toFixed(2)) + '</td>'; }).join("") +
          '<td class="mono">' + fmtR(+x.u.toFixed(2)) + '</td><td class="mono">' + fmtR(+x.d.toFixed(2)) + '</td><td class="mono"><b>' + f2(x.score) + '</b></td></tr>';
      }).join("") + '</tbody></table>';
    document.querySelector("#t-rank").textContent = "Ranking de muestras de la tarea";
    document.querySelector("#t-rank + .sub").textContent = ADMIN
      ? "Promedio de los catadores por criterio en cada muestra. Solo cuentan las evaluaciones completas."
      : "Tu nota por criterio en cada muestra. Toca una fila para abrirla.";
    document.querySelector("#t-rank + .sub").textContent += " Notas en escala 1–" + escalaDe(TAREA) + ".";
    var rs = document.getElementById("reset-all"); rs.hidden = true; rs.style.display = "none";
    var cp = document.getElementById("copy-all"); cp.textContent = ADMIN ? "Descargar para Excel" : "Copiar todo para Excel";
  }
  var renderHomeOriginal = renderHome;
  renderHome = renderResumen;
  function abrirMesaResumen(e) {
    var b = e.target.closest("[data-resumen]"); if (!b) return;
    e.stopPropagation();
    var m = buscar(b.dataset.resumen); if (!m) return;
    entrar(m, true); navigate("muestra-" + code(+(b.dataset.im || 0)));
  }
  document.getElementById("samples").addEventListener("click", abrirMesaResumen, true);
  document.getElementById("rank").addEventListener("click", abrirMesaResumen, true);
  // Excel: el admin descarga todo lo del servidor; el catador copia todas sus mesas.
  document.getElementById("copy-all").addEventListener("click", function (e) {
    if (!TAREA) return;
    e.stopImmediatePropagation();
    var msg = document.getElementById("copy-msg");
    if (ADMIN) { location.href = "resultados.php?csv=1&tarea=" + encodeURIComponent(TAREA.id); msg.textContent = "Descargando el archivo para Excel con todas las evaluaciones."; return; }
    var cab = ["Tarea", "Mesa", "Muestra", "Café"].concat(CRITERIA.map(function (c) { return c.es; }),
      ["Tazas", "No uniformes", "Defectuosas", "Puntaje", "Nivel de tueste", "Fragancia", "Aroma", "Sabor", "Post gusto (sabores básicos)", "Tipo de acidez", "Cuerpo y sensación en boca"]);
    var filas = [cab.join("\t")];
    datosResumen().forEach(function (x) {
      if (x.score === null) return;
      var d = x.desc || {}, j = function (k) { var v = (d[k] || []).slice(), viejo = { fr: "fx", ar: "fc", sa: "sc", ac: "ax", bo: "mc" }[k]; (d[viejo] || []).forEach(function (y) { if (v.indexOf(y) < 0) v.push(y); }); return v.join(", "); };
      filas.push([titulo(TAREA), x.mesa, x.cod, x.cafe].concat(x.r.map(function (v) { return +v.toFixed(2); }),
        [x.tazas, x.u, x.d, x.score, j("tu"), j("fr"), j("ar"), j("sa"), j("pg"), j("ac"), j("bo")]).join("\t"));
    });
    var hecho = function () { msg.textContent = "Copiada(s) " + (filas.length - 1) + " muestra(s). Pégalas en Excel o Google Sheets."; };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(filas.join("\n")).then(hecho, function () { msg.textContent = "El navegador no permitió copiar."; });
    else msg.textContent = "El navegador no permitió copiar.";
  }, true);


  route();
})(window.CVA_CONFIG, window.CVA_ADMIN);
