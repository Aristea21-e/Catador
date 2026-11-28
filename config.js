/* =====================================================================
   Mesas publicadas · Panel CVA
   ---------------------------------------------------------------------
   - El admin entra por /admin.php (con contraseña) y crea, edita o
     elimina mesas, cada una con sus muestras.
   - mesa.php entrega las mesas publicadas como CVA_CONFIG = {mesas:[...]}
     antes de cargar este archivo.
   - Cada catador elige su mesa al entrar (o usa un link directo
     ?mesa=3). Sus tazas se guardan por separado para cada mesa.
   - Si el admin cambia una mesa (número o nombres), los catadores de
     esa mesa la empiezan desde cero.
   ===================================================================== */
(function cvaMesas(DATA, ADMIN) {
  var K_ACTUAL = "cva-mesa-actual", K_GUARDADAS = "cva-mesas-guardadas";

  function ls(k, v) {
    try {
      if (v === undefined) return JSON.parse(localStorage.getItem(k) || "null");
      localStorage.setItem(k, JSON.stringify(v));
    } catch (e) { return null; }
  }
  function norm(m) {
    var names = (Array.isArray(m && m.muestras) ? m.muestras : []).slice(0, MAX_SAMPLES)
      .map(function (n) { return String(n == null ? "" : n); });
    return { mesa: String(m && m.mesa != null ? m.mesa : "").trim() || "—", muestras: names.length ? names : [""] };
  }
  function lista(d) {
    if (d && Array.isArray(d.mesas)) return d.mesas.map(norm);
    if (d && Array.isArray(d.muestras)) return [norm(d)]; // formato antiguo: una sola mesa
    return [];
  }
  var MESAS = lista(DATA);
  function firma(m) { return JSON.stringify([m.mesa, m.muestras]); }
  function buscar(id) { for (var i = 0; i < MESAS.length; i++) if (MESAS[i].mesa === id) return MESAS[i]; return null; }
  function esc2(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  /* ---------- Cambiar de mesa sin perder las tazas de cada una ---------- */
  function guardarActual() {
    if (!config.mesa) return;
    var g = ls(K_GUARDADAS) || {};
    g[config.mesa] = { sig: config.sig || null, samples: samples };
    ls(K_GUARDADAS, g);
  }
  function entrar(m, configured) {
    var sig = firma(m);
    if (config.mesa !== m.mesa) {
      guardarActual();
      var prev = (ls(K_GUARDADAS) || {})[m.mesa];
      samples = (prev && Array.isArray(prev.samples) && (ADMIN || prev.sig === sig)) ? prev.samples : freshSamples(false);
    } else if (!ADMIN && config.sig !== sig) {
      samples = freshSamples(false); // el admin cambió esta mesa: se empieza de cero
    }
    var pad = freshSamples(false);
    for (var i = samples.length; i < MAX_SAMPLES; i++) samples.push(pad[i]);
    m.muestras.forEach(function (n, i) { samples[i].desc = n; samples[i].example = false; });
    config = { mesa: m.mesa, count: m.muestras.length, configured: configured, sig: sig };
    N_SAMPLES = m.muestras.length;
    ls(K_ACTUAL, m.mesa);
    persist();
  }

  /* ---------- Pantalla para elegir mesa ---------- */
  var elegir = false;
  var vista = document.createElement("div");
  vista.className = "view"; vista.id = "view-mesas"; vista.hidden = true;
  vista.innerHTML =
    '<div class="cfg"><header><div class="brand"><h1>Elige tu mesa</h1>' +
    '<p>Selecciona la mesa en la que vas a catar. Puedes cambiarla después desde el panel.</p></div></header>' +
    '<div class="samples" id="mesas-lista"></div></div>';
  document.querySelector(".wrap").prepend(vista);
  document.getElementById("mesas-lista").addEventListener("click", function (e) {
    var b = e.target.closest("[data-mesa]"); if (!b) return;
    var m = buscar(b.dataset.mesa); if (!m) return;
    entrar(m, true); elegir = false; navigate("inicio");
  });
  function pintarLista() {
    var g = ls(K_GUARDADAS) || {};
    document.getElementById("mesas-lista").innerHTML = MESAS.map(function (m) {
      var prev = m.mesa === config.mesa ? { sig: config.sig, samples: samples } : g[m.mesa];
      var tazas = prev && prev.sig === firma(m) ? prev.samples.slice(0, m.muestras.length).reduce(function (a, s) { return a + s.cups.length; }, 0) : 0;
      var nombres = m.muestras.filter(Boolean).slice(0, 3).join(" · ");
      return '<button type="button" class="sample" data-mesa="' + esc2(m.mesa) + '">' +
        '<div class="top"><span class="code">Mesa ' + esc2(m.mesa) + '</span>' + (m.mesa === config.mesa ? '<span class="pill">Actual</span>' : "") + '</div>' +
        '<div class="desc">' + (esc2(nombres) || "Sin nombres") + '</div>' +
        '<div class="val" style="font-size:22px">' + m.muestras.length + ' muestra' + (m.muestras.length > 1 ? "s" : "") + '</div>' +
        '<div class="meta">' + (tazas ? tazas + " taza(s) registradas · continuar" : "Sin tazas todavía") + '</div></button>';
    }).join("");
  }

  var rutaOriginal = route;
  route = function () {
    if (elegir) {
      ["view-config", "view-home", "view-detail"].forEach(function (id) { document.getElementById(id).hidden = true; });
      vista.hidden = false; pintarLista();
      document.title = "Elige tu mesa · Panel CVA"; window.scrollTo(0, 0);
      return;
    }
    vista.hidden = true;
    if (!ADMIN && MESAS.length) {
      var h = ""; try { h = location.hash; } catch (e) {}
      if (view === "configurar" || (!view && h === "#configurar")) {
        view = "inicio";
        try { history.replaceState(null, "", "#inicio"); } catch (e) {}
      }
    }
    rutaOriginal();
  };

  /* Botón "Cambiar mesa" en el panel */
  var cambiar = document.createElement("button");
  cambiar.type = "button"; cambiar.textContent = "Cambiar mesa";
  cambiar.addEventListener("click", function () { elegir = true; route(); });
  var openCfg = document.getElementById("open-cfg");
  openCfg.after(cambiar);
  function actualizarCambiar() { cambiar.hidden = MESAS.length < 2; cambiar.style.display = MESAS.length < 2 ? "none" : ""; }
  actualizarCambiar();

  /* ---------- Mesa inicial ---------- */
  function mesaInicial() {
    var q = null; try { q = new URLSearchParams(location.search).get("mesa"); } catch (e) {}
    return (q && buscar(q.trim())) || buscar(ls(K_ACTUAL)) || (config.mesa && buscar(config.mesa)) || null;
  }

  if (ADMIN) {
    var ini = mesaInicial() || MESAS[0];
    if (ini) entrar(ini, !!config.configured || config.mesa === ini.mesa);
    prepararAdmin();
  } else if (MESAS.length) {
    openCfg.hidden = true; openCfg.style.display = "none";
    var m0 = mesaInicial() || (MESAS.length === 1 ? MESAS[0] : null);
    if (m0) entrar(m0, true); else elegir = true;
  }

  /* ---------- Admin: crear, editar, eliminar y publicar mesas ---------- */
  function prepararAdmin() {
    var editando = MESAS.length ? config.mesa : null; // número original de la mesa en edición (null = nueva)
    openCfg.textContent = "Configurar mesas (admin)";
    var save = document.getElementById("cfg-save");
    save.textContent = "Guardar y publicar";
    document.querySelector("#view-config h1").textContent = "Mesas de catación (admin)";
    document.querySelector("#view-config .brand p").textContent =
      "Crea las mesas y sus muestras. Al guardar se publican y los catadores las ven al recargar.";

    var barra = document.createElement("section");
    barra.className = "card";
    barra.innerHTML = '<h2>Mesas publicadas</h2><p class="sub" id="adm-sub"></p>' +
      '<div class="presets" id="adm-mesas" style="margin-top:0"></div>' +
      '<div class="presets"><button type="button" id="adm-nueva">+ Nueva mesa</button>' +
      '<button type="button" class="danger" id="adm-borrar">Eliminar esta mesa</button>' +
      '<a href="admin.php?salir=1" style="margin-left:auto;align-self:center;font-size:13px;color:var(--muted)">Cerrar sesión de admin</a></div>';
    document.getElementById("cfg-form").prepend(barra);

    function pintarBarra() {
      document.getElementById("adm-mesas").innerHTML = MESAS.length ? MESAS.map(function (m) {
        var sel = m.mesa === editando;
        return '<button type="button" data-editar="' + esc2(m.mesa) + '"' + (sel ? ' class="primary" aria-pressed="true"' : "") + '>Mesa ' + esc2(m.mesa) + ' · ' + m.muestras.length + '</button>';
      }).join("") : '<span class="sub" style="margin:0">Todavía no hay mesas publicadas.</span>';
      document.getElementById("adm-sub").textContent = editando === null
        ? "Estás creando una mesa nueva. Llena los datos y pulsa Guardar y publicar."
        : "Editando la mesa " + editando + ". Elige otra para cambiarla o crea una nueva.";
      var borrar = document.getElementById("adm-borrar");
      borrar.hidden = editando === null; borrar.style.display = editando === null ? "none" : "";
    }
    pintarBarra();

    document.getElementById("adm-mesas").addEventListener("click", function (e) {
      var b = e.target.closest("[data-editar]"); if (!b) return;
      var m = buscar(b.dataset.editar); if (!m) return;
      entrar(m, true); editando = m.mesa; openConfig(); pintarBarra(); document.getElementById("cfg-hint").textContent = "";
    });
    document.getElementById("adm-nueva").addEventListener("click", function () {
      editando = null;
      guardarActual(); // las tazas del admin en la mesa actual no se pierden
      samples = freshSamples(false);
      config = { mesa: "", count: 6, configured: false };
      N_SAMPLES = 6;
      openConfig();
      document.getElementById("cfg-hint").textContent = "";
      pintarBarra(); document.getElementById("cfg-mesa").focus();
    });
    armButton(document.getElementById("adm-borrar"), "Eliminar esta mesa", function () {
      if (editando === null) return;
      if (MESAS.length < 2) { aviso("Debe quedar al menos una mesa publicada.", false); return; }
      var nueva = MESAS.filter(function (m) { return m.mesa !== editando; });
      var borrada = editando;
      publicar(nueva, function () {
        var g = ls(K_GUARDADAS) || {}; delete g[borrada]; ls(K_GUARDADAS, g);
        config.mesa = ""; entrar(MESAS[0], true); editando = MESAS[0].mesa; openConfig(); pintarBarra();
        aviso("Mesa " + borrada + " eliminada.", true);
      });
    });

    // saveConfig() del panel corre primero y deja config/samples listos; aquí se publica.
    save.addEventListener("click", function () {
      if (!document.getElementById("cfg-mesa").value.trim() || !config.configured) return; // faltó el número de mesa
      var m = norm({ mesa: config.mesa, muestras: samples.slice(0, N_SAMPLES).map(function (s) { return s.desc || ""; }) });
      var choca = MESAS.some(function (x) { return x.mesa === m.mesa && x.mesa !== editando; });
      if (choca) { aviso("Ya existe la mesa " + m.mesa + ". Usa otro número o edita esa mesa.", false); navigate("configurar"); return; }
      var nueva = MESAS.slice(), i = editando === null ? -1 : nueva.findIndex(function (x) { return x.mesa === editando; });
      if (i >= 0) nueva[i] = m; else nueva.push(m);
      nueva.sort(function (a, b) { return a.mesa.localeCompare(b.mesa, "es", { numeric: true }); });
      publicar(nueva, function () {
        editando = m.mesa; config.sig = firma(m); ls(K_ACTUAL, m.mesa); persist(); pintarBarra();
        aviso("Mesa " + m.mesa + " publicada (" + MESAS.length + " mesa(s) en total). Los catadores la ven al recargar.", true);
      });
    });
  }

  function publicar(nuevas, listo) {
    fetch("guardar.php", {
      method: "POST", credentials: "same-origin",
      headers: { "Content-Type": "application/json", "X-CVA-Token": ADMIN.token },
      body: JSON.stringify({ mesas: nuevas })
    }).then(function (r) { return r.json().catch(function () { return { ok: false, error: "Respuesta inválida del servidor" }; }); })
      .then(function (res) {
        if (res.ok) { MESAS = nuevas.map(norm); actualizarCambiar(); listo(); }
        else aviso("No se publicó: " + (res.error || "error desconocido"), false);
      })
      .catch(function () { aviso("No se publicó: sin conexión con el servidor.", false); });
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
