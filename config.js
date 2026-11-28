/* =====================================================================
   Mesa fija · Panel CVA
   ---------------------------------------------------------------------
   - La mesa la publica el admin desde /admin.php (con contraseña).
     mesa.php la entrega como CVA_CONFIG antes de cargar este archivo.
   - Los catadores ven la mesa publicada y no pueden cambiarla.
   - Si el admin cambia la mesa o los nombres, cada catador empieza esa
     mesa nueva desde cero (sus tazas de la mesa anterior se descartan).
   ===================================================================== */
(function cvaFijo(CFG, ADMIN) {
  var valido = CFG && Array.isArray(CFG.muestras) && CFG.muestras.length > 0;

  function firma() {
    var names = CFG.muestras.slice(0, MAX_SAMPLES).map(function (n) { return String(n == null ? "" : n); });
    var mesa = String(CFG.mesa == null ? "" : CFG.mesa).trim() || "—";
    return JSON.stringify([mesa, names]);
  }

  function aplicar(configured, borrarTazas) {
    var names = CFG.muestras.slice(0, MAX_SAMPLES).map(function (n) { return String(n == null ? "" : n); });
    var mesa = String(CFG.mesa == null ? "" : CFG.mesa).trim() || "—";
    if (borrarTazas) samples = freshSamples(false); // mesa nueva: empieza sin tazas
    names.forEach(function (n, i) { samples[i].desc = n; samples[i].example = false; });
    config = { mesa: mesa, count: names.length, configured: configured, sig: firma() };
    N_SAMPLES = names.length;
    persist();
  }

  if (ADMIN) {
    // El admin ve siempre lo último publicado (sin borrar sus tazas).
    if (valido && config.sig !== firma()) aplicar(!!config.configured, false);

    var save = document.getElementById("cfg-save");
    save.textContent = "Guardar y publicar";
    var salir = document.createElement("a");
    salir.href = "admin.php?salir=1";
    salir.textContent = "Cerrar sesión de admin";
    salir.style.cssText = "font-size:13px;color:var(--muted)";
    save.before(salir);
    var open = document.getElementById("open-cfg");
    if (open) open.textContent = "Configurar mesa (admin)";

    // saveConfig() del panel corre primero y deja config/samples listos; aquí se publican.
    save.addEventListener("click", function () {
      if (!document.getElementById("cfg-mesa").value.trim() || !config.configured) return; // faltó el número de mesa
      var datos = { mesa: config.mesa, muestras: samples.slice(0, N_SAMPLES).map(function (s) { return s.desc || ""; }) };
      fetch("guardar.php", {
        method: "POST", credentials: "same-origin",
        headers: { "Content-Type": "application/json", "X-CVA-Token": ADMIN.token },
        body: JSON.stringify(datos)
      }).then(function (r) { return r.json().catch(function () { return { ok: false, error: "Respuesta inválida del servidor" }; }); })
        .then(function (res) {
          if (res.ok) {
            CFG = datos; config.sig = firma(); persist();
            aviso("Mesa " + res.mesa + " publicada con " + res.muestras + " muestra(s). Los catadores ya la ven al recargar.", true);
          } else aviso("No se publicó: " + (res.error || "error desconocido"), false);
        })
        .catch(function () { aviso("No se publicó: sin conexión con el servidor.", false); });
    });
  } else if (valido) {
    aplicar(true, config.sig !== firma());
    var btn = document.getElementById("open-cfg");
    if (btn) { btn.hidden = true; btn.style.display = "none"; }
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
