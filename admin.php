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
        else { session_regenerate_id(true); $_SESSION['admin'] = true; header('Location: ./?admin=1#configurar'); exit; }
    } else {
        if (password_verify($clave, $hash)) {
            session_regenerate_id(true);
            $_SESSION['admin'] = true;
            header('Location: ./?admin=1#configurar');
            exit;
        }
        sleep(1); // frena intentos repetidos
        $error = 'Contraseña incorrecta.';
    }
}

if (!empty($_SESSION['admin'])) { header('Location: ./?admin=1#configurar'); exit; }
$primera = ($hash === null);
?><!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Admin · Panel CVA</title>
<link href="https://fonts.googleapis.com/css2?family=Nunito+Sans:opsz,wght@6..12,400;6..12,700;6..12,800&display=swap" rel="stylesheet">
<style>
:root{--bg:#f5f4f7;--surface:#fff;--ink:#2f2b36;--muted:#6e6878;--line:#e8e4ee;--accent:#7b3fa0;--accent-ink:#5f2c80;--accent-soft:#efe5f6;--orange:#f15a1b;--cherry:#c2362b}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--ink);font:16px/1.5 "Nunito Sans","Segoe UI",system-ui,sans-serif;padding:20px}
.card{width:100%;max-width:400px;background:var(--surface);border:1px solid var(--line);border-radius:16px;padding:28px 24px;box-shadow:0 2px 12px rgba(40,20,60,.06)}
.icono{width:56px;height:56px;border-radius:50%;background:var(--orange);display:grid;place-items:center;margin-bottom:14px}
.icono svg{width:28px;height:28px}
h1{font-size:24px;font-weight:800;margin:0 0 4px}
p{color:var(--muted);margin:0 0 18px;font-size:15px}
label{display:block;font-weight:800;font-size:15px;margin:14px 0 6px}
input{width:100%;font:16px inherit;min-height:48px;padding:10px 12px;border-radius:10px;border:1.5px solid var(--line);background:var(--surface);color:var(--ink)}
input:focus{outline:none;border-color:var(--accent);box-shadow:0 0 0 3px var(--accent-soft)}
button{width:100%;margin-top:20px;font:800 16px inherit;min-height:48px;border-radius:10px;border:0;background:var(--accent);color:#fff;cursor:pointer}
button:hover{background:var(--accent-ink)}
.err{color:var(--cherry);font-size:14px;font-weight:700;margin:12px 0 0}
.ok{color:var(--accent);font-size:14px;font-weight:700;margin:0 0 12px}
a{color:var(--accent);font-weight:700}
.volver{display:block;text-align:center;margin-top:18px;font-size:14px}
</style>
</head>
<body>
<form class="card" method="post" autocomplete="off">
  <div class="icono" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/></svg></div>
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
