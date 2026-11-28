/* Configuración fija de la mesa · Panel CVA
   Generado 28/11/2026, 2:10:43 p.m.. Súbelo a GitHub reemplazando config.js.
   Admin: abre el link con ?admin para volver a configurar. */

var CVA_CONFIG = {
  "mesa": "1",
  "muestras": [
    "Muestra A",
    "Muestra B",
    "Muestra C",
    "",
    "",
    ""
  ]
};

/* ---------- No hace falta editar nada debajo de esta línea ---------- */
(function cvaFijo(CFG) {
  var admin = /[?&]admin(=|&|$)/.test(location.search);
  var valido = CFG && Array.isArray(CFG.muestras) && CFG.muestras.length > 0;

  function firma() {
    var names = CFG.muestras.slice(0, MAX_SAMPLES).map(function (n) { return String(n == null ? "" : n); });
    var mesa = String(CFG.mesa == null ? "" : CFG.mesa).trim() || "—";
    return JSON.stringify([mesa, names]);
  }

  function aplicar(configured) {
    var names = CFG.muestras.slice(0, MAX_SAMPLES).map(function (n) { return String(n == null ? "" : n); });
    var mesa = String(CFG.mesa == null ? "" : CFG.mesa).trim() || "—";
    var sig = JSON.stringify([mesa, names]);
    if (!admin && config.sig !== sig) samples = freshSamples(false); // mesa nueva: empieza sin tazas
    names.forEach(function (n, i) { samples[i].desc = n; samples[i].example = false; });
    config = { mesa: mesa, count: names.length, configured: configured, sig: sig };
    N_SAMPLES = names.length;
    persist();
  }

  if (admin) {
    // El admin ve siempre lo último publicado (sin borrar sus tazas).
    if (valido && config.sig !== firma()) aplicar(!!config.configured);

    var btn = document.createElement("button");
    btn.type = "button";
    btn.id = "cfg-export";
    btn.textContent = "Descargar config.js";
    document.getElementById("cfg-save").before(btn);
    btn.addEventListener("click", function () {
      var mesaEl = document.getElementById("cfg-mesa");
      var mesa = mesaEl.value.trim();
      if (!mesa) { document.getElementById("cfg-hint").textContent = "Escribe el número de mesa antes de descargar."; mesaEl.focus(); return; }
      var n = clampCount(cfgCount.value);
      var nuevo = { mesa: mesa, muestras: [] };
      for (var i = 0; i < n; i++) nuevo.muestras.push((draftNames[i] || "").trim());
      var src = "/* Configuración fija de la mesa · Panel CVA\n" +
        "   Generado " + new Date().toLocaleString() + ". Súbelo a GitHub reemplazando config.js.\n" +
        "   Admin: abre el link con ?admin para volver a configurar. */\n\n" +
        "var CVA_CONFIG = " + JSON.stringify(nuevo, null, 2) + ";\n\n" +
        "/* ---------- No hace falta editar nada debajo de esta línea ---------- */\n" +
        "(" + cvaFijo.toString() + ")(CVA_CONFIG);\n";
      var a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([src], { type: "text/javascript" }));
      a.download = "config.js";
      document.body.append(a); a.click(); a.remove();
      document.getElementById("cfg-hint").textContent =
        "Listo: sube config.js a GitHub (reemplaza el anterior). En 1–2 minutos los catadores verán la mesa " + mesa + " con " + n + " muestra(s).";
    });
  } else if (valido) {
    aplicar(true);
    var open = document.getElementById("open-cfg");
    if (open) { open.hidden = true; open.style.display = "none"; }
    var rutaOriginal = route;
    route = function () {
      var h = ""; try { h = location.hash; } catch (e) {}
      if (view === "configurar" || (!view && h === "#configurar")) {
        view = "inicio";
        try { history.replaceState(null, "", "#inicio"); } catch (e) {}
      }
      rutaOriginal();
    };
  }
  route();
})(CVA_CONFIG);
