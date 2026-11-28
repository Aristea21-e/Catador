<?php
/* Acceso del admin: crear contraseña (solo la primera vez), entrar y salir. */
require __DIR__ . '/lib.php';
cva_sin_cache();
cva_sesion();

$hash = cva_hash_clave();
$error = '';

if (isset($_GET['salir'])) {
    $_SESSION = [];
    session_destroy();
    setcookie('cva_admin', '', time() - 3600, '/');
    header('Location: ./admin.php?fuera=1');
    exit;
}

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $clave = (string) ($_POST['clave'] ?? '');
    if ($hash === null) {
        // Primera vez: se crea la contraseña.
        $repite = (string) ($_POST['repite'] ?? '');
        if (mb_strlen($clave) < 8) $error = 'La contraseña debe tener al menos 8 caracteres.';
        elseif ($clave !== $repite) $error = 'Las contraseñas no coinciden.';
        elseif (!cva_guardar_clave($clave)) $error = 'No se pudo guardar la contraseña en el servidor.';
        else { session_regenerate_id(true); $_SESSION['admin'] = true; header('Location: ./#configurar'); exit; }
    } else {
        if (password_verify($clave, $hash)) {
            session_regenerate_id(true);
            $_SESSION['admin'] = true;
            header('Location: ./#configurar');
            exit;
        }
        sleep(1); // frena intentos repetidos
        $error = 'Contraseña incorrecta.';
    }
}

if (!empty($_SESSION['admin'])) { header('Location: ./#configurar'); exit; }
$primera = ($hash === null);
?><!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Admin · Panel CVA</title>
<style>
:root{--bg:#f3f4f1;--surface:#fff;--ink:#1d2421;--muted:#5f6b66;--line:#d9dfdb;--accent:#1f6b52;--cherry:#a3342b}
@media (prefers-color-scheme:dark){:root{--bg:#111614;--surface:#1a201e;--ink:#e7ece9;--muted:#9aa8a1;--line:#2d3633;--accent:#5fc39c;--cherry:#ee8a7f}}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--ink);font:15px/1.5 "Segoe UI",system-ui,sans-serif;padding:20px}
.card{width:100%;max-width:380px;background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:28px}
h1{font-size:22px;margin:0 0 4px}
p{color:var(--muted);margin:0 0 18px;font-size:14px}
label{display:block;font-weight:600;font-size:14px;margin:12px 0 6px}
input{width:100%;font:15px inherit;padding:10px 12px;border-radius:6px;border:1px solid var(--line);background:var(--surface);color:var(--ink)}
input:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
button{width:100%;margin-top:18px;font:600 15px inherit;padding:10px;border-radius:6px;border:1px solid var(--accent);background:var(--accent);color:var(--surface);cursor:pointer}
.err{color:var(--cherry);font-size:14px;margin:12px 0 0}
.ok{color:var(--accent);font-size:14px;margin:0 0 12px}
a{color:var(--accent)}
.volver{display:block;text-align:center;margin-top:16px;font-size:14px}
</style>
</head>
<body>
<form class="card" method="post" autocomplete="off">
  <h1><?= $primera ? 'Crear contraseña de admin' : 'Acceso admin' ?></h1>
  <p><?= $primera
      ? 'Es la primera vez. Elige la contraseña con la que el admin configurará la mesa.'
      : 'Entra para configurar y publicar la mesa de catación.' ?></p>
  <?php if (isset($_GET['fuera'])): ?><p class="ok">Sesión cerrada.</p><?php endif; ?>
  <label for="clave">Contraseña</label>
  <input type="password" id="clave" name="clave" required <?= $primera ? 'minlength="8" autocomplete="new-password"' : 'autocomplete="current-password"' ?> autofocus>
  <?php if ($primera): ?>
  <label for="repite">Repite la contraseña</label>
  <input type="password" id="repite" name="repite" required minlength="8" autocomplete="new-password">
  <?php endif; ?>
  <?php if ($error): ?><p class="err"><?= htmlspecialchars($error) ?></p><?php endif; ?>
  <button type="submit"><?= $primera ? 'Crear y entrar' : 'Entrar' ?></button>
  <a class="volver" href="./">Volver al panel</a>
</form>
</body>
</html>
