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
    var tz = parseInt(m && m.tazas, 10);
    return { mesa: String(m && m.mesa != null ? m.mesa : "").trim() || "—", muestras: names.length ? names : [""],
             tazas: isNaN(tz) ? 5 : Math.min(10, Math.max(1, tz)) };
  }
  function esc2(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function fecha(iso) {
    var d = new Date(iso);
    if (isNaN(d)) return "";
    return d.toLocaleString("es-PE", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "America/Lima" });
  }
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
    MAX_CUPS = m.tazas;
    Array.prototype.forEach.call(document.querySelectorAll(".ui-max"), function (e) { e.textContent = m.tazas; });
    ls(K_ACTUAL, k);
    persist();
  }
  function salirDeMesa() { guardarActual(); samples = freshSamples(false); config = { mesa: "", count: 6, configured: false }; N_SAMPLES = 6; }

  /* ---------- Vistas extra: elegir mesa y "sin tarea activa" ---------- */
  var elegir = false;
  var wrap = document.querySelector(".wrap");
  var vista = document.createElement("div");
  vista.className = "view"; vista.id = "view-mesas"; vista.hidden = true;
  vista.innerHTML =
    '<div class="cfg"><header><div class="brand"><h1>Elige tu mesa</h1>' +
    '<p>Elige la tarea y la mesa en la que vas a catar. Puedes cambiarla después desde el panel.</p></div></header>' +
    '<div class="field" id="mesa-busca-caja" style="margin-bottom:14px"><label for="mesa-busca">Buscar mesa</label>' +
    '<input id="mesa-busca" type="search" inputmode="numeric" placeholder="Escribe el número de mesa"></div>' +
    '<div id="mesas-lista" class="stack"></div></div>';
  var espera = document.createElement("div");
  espera.className = "view"; espera.id = "view-espera"; espera.hidden = true;
  espera.innerHTML = '<div class="cfg"><div class="card empty-card"><h2 style="font-size:22px;margin-bottom:8px">No hay tareas activas</h2>' +
    '<p>Cuando el admin active una tarea, aparecerá aquí. Recarga la página en un momento.</p>' +
    '<button type="button" class="primary" onclick="location.reload()">Recargar</button></div></div>';
  wrap.prepend(espera); wrap.prepend(vista);

  document.getElementById("mesa-busca").addEventListener("input", function () { pintarLista(); });
  document.getElementById("mesas-lista").addEventListener("click", function (e) {
    var b = e.target.closest("[data-mesa]"); if (!b) return;
    var t = ADMIN ? TAREA : buscarTarea(b.dataset.t); if (!t) return;
    if (!ADMIN) usarTarea(t);
    var m = buscar(b.dataset.mesa); if (!m) return;
    entrar(m, true); elegir = false; actualizarCambiar(); navigate(N_SAMPLES === 1 && !ADMIN ? "muestra-001" : "inicio");
  });
  function pintarLista() {
    var g = ls(K_GUARDADAS) || {};
    var q = ((document.getElementById("mesa-busca") || {}).value || "").trim().toLowerCase();
    var caja = document.getElementById("mesa-busca-caja");
    var total = ADMIN ? MESAS.length : totalMesas();
    caja.hidden = total <= 8; caja.style.display = total <= 8 ? "none" : "";
    var grupos = ADMIN ? (TAREA ? [TAREA] : []) : ACTIVAS;
    document.getElementById("mesas-lista").innerHTML = grupos.map(function (t) {
      var mesas = mesasDe(t).filter(function (m) { return !q || m.mesa.toLowerCase().indexOf(q) === 0 || (m.muestras[0] || "").toLowerCase().indexOf(q) >= 0; });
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
            '<div class="val" style="font-size:20px;line-height:1.2">' + (esc2(nombres) || "Café sin nombre") + '</div>' +
            '<div class="desc">' + m.tazas + ' taza' + (m.tazas > 1 ? "s" : "") + '</div>' +
            '<div class="meta">' + (pr.tipo === "ok" ? "Evaluada · puntaje " + pr.txt : pr.tipo === "va" ? pr.txt + " criterios · continuar" : "Sin empezar") + '</div></button>';
        }).join("") + '</div></section>';
    }).join("");
  }

  /* Avance de una mesa: sin empezar, criterios que faltan o puntaje */
  function progreso(m, t) {
    var k = clave(m, t), g = ls(K_GUARDADAS) || {};
    var prev = k === config.clave ? { sig: config.sig, samples: samples } : g[k];
    if (!prev || prev.sig !== firma(m, t) || !prev.samples || !prev.samples[0]) return { tipo: "nada", txt: "Sin empezar" };
    var s0 = prev.samples[0];
    if (s0.cups && s0.cups.length) { var r = result(s0); return { tipo: "ok", txt: fmt(r.score), score: r.score }; }
    var faltan = s0.ev ? s0.ev.r.filter(function (v) { return !(v >= 1); }).length : 8;
    return faltan < 8 ? { tipo: "va", txt: "Faltan " + faltan } : { tipo: "nada", txt: "Sin empezar" };
  }

  /* Fila de mesas en la evaluación: pasar de una mesa a otra sin perder lo avanzado */
  var fila = document.createElement("div");
  fila.className = "mesas-fila"; fila.setAttribute("role", "tablist"); fila.setAttribute("aria-label", "Mesas de la tarea");
  document.querySelector("#view-detail .detail-bar").after(fila);
  fila.addEventListener("click", function (e) {
    var b = e.target.closest("button"); if (!b) return;
    if (b.dataset.otras) { elegir = true; route(); return; }
    var m = buscar(b.dataset.mesa); if (!m || clave(m) === config.clave) return;
    entrar(m, true); navigate(N_SAMPLES === 1 ? "muestra-001" : "inicio");
    var act = fila.querySelector(".sel"); if (act) act.scrollIntoView({ inline: "center", block: "nearest" });
  });
  function pintarFila() {
    var det = document.getElementById("view-detail");
    var mostrar = det && !det.hidden && TAREA && MESAS.length > 1;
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
  cambiar.addEventListener("click", function () { elegir = true; route(); });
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
      var m0 = mesaInicial();
      if (m0) {
        entrar(m0, true);
        var h0 = ""; try { h0 = location.hash; } catch (e) {}
        if (N_SAMPLES === 1 && !/^#muestra-/.test(h0)) { try { history.replaceState(null, "", "#muestra-001"); } catch (e) {} }
      } else elegir = true;
    }
  }

  /* ---------- Admin: tareas y mesas ---------- */
  function prepararAdmin() {
    var editando = MESAS.length ? config.mesa : null; // número original de la mesa en edición (null = nueva)
    openCfg.textContent = "Tareas y mesas (admin)";
    document.querySelector("#view-config h1").textContent = "Tareas y mesas (admin)";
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
      '  <div class="field"><label for="t-detalle">Descripción</label><input id="t-detalle" type="text" maxlength="120" placeholder="Ej. Catación de lotes de Jaén"><small id="t-ayuda">Opcional. Obligatoria si eliges OTRO.</small></div>' +
      '</div><div class="presets"><button type="button" class="primary" id="t-crear">Crear tarea</button></div>' +
      '<div class="tablewrap" style="margin-top:14px"><table><thead><tr><th>Tarea</th><th style="text-align:left">Registrada</th><th style="text-align:left">Mesas</th><th style="text-align:left">Estado</th><th style="text-align:left">Acciones</th></tr></thead><tbody id="t-lista"></tbody></table></div>';
    form.prepend(tarjeta);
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
      '<label>Tazas <input id="b-tazas" type="number" min="1" max="10" value="5"></label>' +
      '<button type="button" class="primary" id="b-crear">Crear mesas</button></div>' +
      '<p class="sub" style="margin:6px 0 0">Se crean las que falten (máximo 100 por tarea). Luego escribe el café de cada una.</p></div>';
    tarjeta.after(barra);

    /* Tarjeta con los datos de la mesa: número, café y tazas */
    var mcard = document.createElement("section");
    mcard.className = "card";
    mcard.innerHTML = '<h2 id="m-titulo">Datos de la mesa</h2>' +
      '<p class="sub">Cada mesa tiene una sola muestra (un café). Define cuántas tazas evalúa cada catador.</p>' +
      '<div class="cfg-fields">' +
      '<div class="field"><label for="m-num">Número de mesa</label><input id="m-num" type="text" inputmode="numeric" maxlength="12" placeholder="Ej. 3"><small>Obligatorio.</small></div>' +
      '<div class="field"><label for="m-cafe">Café de la muestra</label><input id="m-cafe" type="text" maxlength="80" placeholder="Ej. Jaén lavado, lote 33"><small>Origen, productor, lote o código.</small></div>' +
      '<div class="field"><label for="m-tazas">Número de tazas</label><div class="stepper">' +
      '<button type="button" id="m-menos" aria-label="Quitar una taza">−</button>' +
      '<input id="m-tazas" type="number" min="1" max="10" step="1" value="5">' +
      '<button type="button" id="m-mas" aria-label="Agregar una taza">+</button></div><small>De 1 a 10 tazas.</small></div>' +
      '</div><div class="cfg-actions"><p class="hint" id="m-hint"></p>' +
      '<button type="button" class="primary" id="m-guardar">Guardar y publicar mesa</button></div>';
    barra.after(mcard);

    /* Tarjeta de resultados: lo que registraron los catadores en esta tarea */
    var rcard = document.createElement("section");
    rcard.className = "card"; rcard.id = "res-card";
    rcard.innerHTML = '<div class="rank-head"><h2 style="margin:0" id="res-tit">Resultados</h2><div class="btns">' +
      '<button type="button" id="res-act">Actualizar</button><a class="btn primary" id="res-csv" href="#">Descargar para Excel</a></div></div>' +
      '<p class="sub" id="res-sub">Evaluaciones guardadas por los catadores.</p><div class="tablewrap" id="res-tabla"></div>';
    mcard.after(rcard);
    function cargarResultados() {
      if (!TAREA) return;
      document.getElementById("res-tit").textContent = "Resultados · " + titulo(TAREA);
      document.getElementById("res-csv").href = "resultados.php?csv=1&tarea=" + encodeURIComponent(TAREA.id);
      fetch("resultados.php?tarea=" + encodeURIComponent(TAREA.id), { credentials: "same-origin", cache: "no-store" })
        .then(function (r) { return r.json(); })
        .then(function (res) {
          var filas = res.resultados || [];
          var completas = filas.filter(function (f) { return f.completa; }).length;
          document.getElementById("res-sub").textContent = filas.length
            ? filas.length + " evaluación(es) · " + completas + " completa(s). Se actualiza cada 30 segundos."
            : "Todavía no hay evaluaciones guardadas en esta tarea.";
          document.getElementById("res-tabla").innerHTML = filas.length ? '<table><thead><tr><th>Mesa</th><th style="text-align:left">Café</th><th style="text-align:left">Catador</th><th>Puntaje</th><th>NU</th><th>DEF</th><th style="text-align:left">Estado</th><th style="text-align:left">Actualizado</th></tr></thead><tbody>' +
            filas.map(function (f) {
              var falta = f.r.filter(function (v) { return v === null; }).length;
              return '<tr><td class="mono"><b>' + esc2(f.mesa) + '</b></td><td style="text-align:left">' + esc2(f.cafe || "—") + '</td><td style="text-align:left">' + esc2(f.nombre) + '</td>' +
                '<td class="mono"><b>' + (f.puntaje === null ? "—" : Number(f.puntaje).toFixed(2)) + '</b></td><td class="mono">' + f.no_uniformes + '</td><td class="mono">' + f.defectuosas + '</td>' +
                '<td style="text-align:left">' + (f.completa ? '<span class="pill">Completa</span>' : '<span class="tag">Faltan ' + falta + '</span>') + '</td>' +
                '<td style="text-align:left">' + esc2(fecha(f.actualizado)) + '</td></tr>';
            }).join("") + '</tbody></table>' : "";
        }).catch(function () { document.getElementById("res-sub").textContent = "No se pudieron cargar los resultados."; });
    }
    document.getElementById("res-act").addEventListener("click", cargarResultados);
    setInterval(function () { var v = document.getElementById("view-config"); if (v && !v.hidden && !document.hidden) cargarResultados(); }, 30000);
    var mTazas = document.getElementById("m-tazas");
    function tazasForm(v) { v = parseInt(v, 10); return isNaN(v) ? 5 : Math.min(10, Math.max(1, v)); }
    document.getElementById("m-menos").addEventListener("click", function () { mTazas.value = tazasForm(mTazas.value) - 1 || 1; });
    document.getElementById("m-mas").addEventListener("click", function () { mTazas.value = tazasForm(+mTazas.value + 1); });
    mTazas.addEventListener("change", function () { mTazas.value = tazasForm(mTazas.value); });
    function llenarForm(m) {
      document.getElementById("m-num").value = m ? m.mesa : "";
      document.getElementById("m-cafe").value = m ? (m.muestras[0] || "") : "";
      mTazas.value = m ? m.tazas : 5;
      document.getElementById("m-titulo").textContent = m ? "Datos de la mesa " + m.mesa : "Nueva mesa";
      document.getElementById("m-hint").textContent = "";
    }

    function pintarTareas() {
      document.getElementById("t-lista").innerHTML = TAREAS.length ? TAREAS.map(function (t) {
        var sel = TAREA && t.id === TAREA.id;
        var n = (t.mesas || []).length;
        return '<tr' + (sel ? ' class="avg"' : "") + '><td><b>' + esc2(t.tipo) + '</b>' + (t.detalle ? '<br><span style="color:var(--muted);white-space:normal">' + esc2(t.detalle) + '</span>' : "") + '</td>' +
          '<td style="text-align:left">' + esc2(fecha(t.creada)) + '</td>' +
          '<td style="text-align:left">' + n + '</td>' +
          '<td style="text-align:left">' + (t.activa ? '<span class="pill">Activa</span>' : '<span style="color:var(--muted)">Inactiva</span>') + '</td>' +
          '<td style="text-align:left"><div class="btns" style="display:flex;gap:6px;flex-wrap:wrap">' +
          (sel ? '<button type="button" disabled>Editando</button>' : '<button type="button" data-t-sel="' + t.id + '">Editar mesas</button>') +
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
        return '<button type="button" data-editar="' + esc2(m.mesa) + '"' + (sel ? ' class="primary" aria-pressed="true"' : "") + '>Mesa ' + esc2(m.mesa) + ' · ' + m.tazas + ' tazas</button>';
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
      enviar({ accion: "crear", tipo: tipo, detalle: det }, function (res) {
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
      if (isNaN(d) || isNaN(h) || d < 1 || h < d) { aviso("Revisa los números: 'Desde' debe ser menor o igual que 'Hasta'.", false); return; }
      var nueva = MESAS.slice(), creadas = 0;
      for (var n = d; n <= h; n++) {
        if (nueva.some(function (x) { return x.mesa === String(n); })) continue;
        nueva.push(norm({ mesa: String(n), muestras: [""], tazas: tz })); creadas++;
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
      var m = norm({ mesa: num, muestras: [document.getElementById("m-cafe").value.trim()], tazas: tazasForm(mTazas.value) });
      mTazas.value = m.tazas;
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

  route();
})(window.CVA_CONFIG, window.CVA_ADMIN);
