<?php
/* Funciones compartidas del panel CVA (login del admin y mesa publicada).
   Los datos (contraseña cifrada y mesa) se guardan FUERA del repositorio,
   para que el despliegue desde GitHub nunca los borre ni los pise. */

const CVA_MAX_MUESTRAS = 24;
const CVA_MAX_MESAS = 40;
const CVA_MAX_TAZAS = 10;
const CVA_TIPOS = ['CLASE', 'EVALUACIÓN', 'INFORME', 'OTRO'];
const CVA_MAX_TAREAS = 300;
date_default_timezone_set('America/Lima');

function cva_dir_datos() {
    static $dir = null;
    if ($dir !== null) return $dir;
    $opciones = [dirname(__DIR__) . '/catador_datos', __DIR__ . '/datos'];
    foreach ($opciones as $d) {
        if ((is_dir($d) || @mkdir($d, 0750, true)) && is_writable($d)) { $dir = $d; break; }
    }
    if ($dir === null) $dir = __DIR__ . '/datos';
    // Si quedó dentro de la web, se bloquea el acceso directo.
    if (strpos($dir, __DIR__) === 0 && is_dir($dir) && !is_file("$dir/.htaccess")) {
        @file_put_contents("$dir/.htaccess", "Require all denied\nDeny from all\n");
    }
    return $dir;
}

function cva_sesion() {
    if (session_status() === PHP_SESSION_ACTIVE) return;
    session_name('cva_admin');
    session_set_cookie_params([
        'lifetime' => 0, 'path' => '/', 'secure' => !empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off',
        'httponly' => true, 'samesite' => 'Lax',
    ]);
    session_start();
}

function cva_es_admin() {
    if (!isset($_COOKIE['cva_admin'])) return false; // los catadores no abren sesión
    cva_sesion();
    return !empty($_SESSION['admin']);
}

function cva_token() {
    cva_sesion();
    if (empty($_SESSION['token'])) $_SESSION['token'] = bin2hex(random_bytes(16));
    return $_SESSION['token'];
}

function cva_hash_clave() {
    $f = cva_dir_datos() . '/clave.php';
    return is_file($f) ? (include $f) : null;
}

function cva_guardar_clave($clave) {
    $h = password_hash($clave, PASSWORD_DEFAULT);
    $ok = file_put_contents(cva_dir_datos() . '/clave.php', '<?php return ' . var_export($h, true) . ";\n", LOCK_EX);
    return $ok !== false;
}

function cva_mesas_por_defecto() {
    return ['mesas' => [['mesa' => '1', 'muestras' => ['Muestra A', 'Muestra B', 'Muestra C', '', '', '']]]];
}

function cva_leer_mesas() {
    $dir = cva_dir_datos();
    if (is_file("$dir/mesas.json")) {
        $d = json_decode((string) file_get_contents("$dir/mesas.json"), true);
        if (is_array($d) && isset($d['mesas']) && is_array($d['mesas'])) return $d;
    }
    if (is_file("$dir/mesa.json")) { // formato anterior: una sola mesa
        $m = json_decode((string) file_get_contents("$dir/mesa.json"), true);
        if (is_array($m) && isset($m['mesa'], $m['muestras'])) return ['mesas' => [$m]];
    }
    return cva_mesas_por_defecto();
}

function cva_guardar_mesas($d) {
    $json = json_encode($d, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    return file_put_contents(cva_dir_datos() . '/mesas.json', $json, LOCK_EX) !== false;
}

/* ---------- Tareas: cada una agrupa sus mesas; el admin activa las que quiera ---------- */
function cva_leer_tareas() {
    $dir = cva_dir_datos();
    if (is_file("$dir/tareas.json")) {
        $d = json_decode((string) file_get_contents("$dir/tareas.json"), true);
        if (is_array($d) && isset($d['tareas']) && is_array($d['tareas'])) return $d;
    }
    // Primera vez: lo publicado antes pasa a ser una tarea activa.
    $fuente = is_file("$dir/mesas.json") ? "$dir/mesas.json" : (is_file("$dir/mesa.json") ? "$dir/mesa.json" : null);
    return ['tareas' => [[
        'id' => 'inicial', 'tipo' => 'OTRO', 'detalle' => 'Tarea inicial',
        'creada' => date('c', $fuente ? filemtime($fuente) : time()),
        'activa' => true, 'mesas' => cva_leer_mesas()['mesas'],
    ]]];
}

function cva_guardar_tareas($d) {
    $json = json_encode($d, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT);
    return file_put_contents(cva_dir_datos() . '/tareas.json', $json, LOCK_EX) !== false;
}

function cva_tareas_activas($d) {
    return array_values(array_filter($d['tareas'], function ($t) { return !empty($t['activa']); }));
}

function cva_sin_cache() {
    header('Cache-Control: no-store, no-cache, must-revalidate');
    header('Pragma: no-cache');
}
