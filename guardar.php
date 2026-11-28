<?php
/* Acciones del admin sobre las tareas. Solo funciona con la sesión del admin.
   Todas responden con la lista completa de tareas actualizada. */
require __DIR__ . '/lib.php';
cva_sin_cache();
header('Content-Type: application/json; charset=utf-8');

function responder($code, $datos) { http_response_code($code); echo json_encode($datos, JSON_UNESCAPED_UNICODE); exit; }
function falla($msg) { responder(400, ['ok' => false, 'error' => $msg]); }

if ($_SERVER['REQUEST_METHOD'] !== 'POST') responder(405, ['ok' => false, 'error' => 'Método no permitido']);
if (!cva_es_admin()) responder(401, ['ok' => false, 'error' => 'La sesión de admin expiró. Vuelve a entrar en /admin.php']);
if (!hash_equals(cva_token(), $_SERVER['HTTP_X_CVA_TOKEN'] ?? '')) responder(403, ['ok' => false, 'error' => 'Token inválido. Recarga la página.']);

$in = json_decode((string) file_get_contents('php://input'), true);
if (!is_array($in)) falla('Datos inválidos');

$d = cva_leer_tareas();
$accion = (string) ($in['accion'] ?? '');
$id = (string) ($in['id'] ?? '');
$idx = null;
foreach ($d['tareas'] as $i => $t) if ($t['id'] === $id) { $idx = $i; break; }
if ($accion !== 'crear' && $idx === null) falla('La tarea ya no existe. Recarga la página.');

switch ($accion) {
    case 'crear':
        $tipo = (string) ($in['tipo'] ?? '');
        $detalle = mb_substr(trim((string) ($in['detalle'] ?? '')), 0, 120);
        if (!in_array($tipo, CVA_TIPOS, true)) falla('Tipo de tarea inválido');
        if ($tipo === 'OTRO' && $detalle === '') falla('Para el tipo OTRO escribe de qué se trata la tarea');
        if (count($d['tareas']) >= CVA_MAX_TAREAS) falla('Hay demasiadas tareas; elimina algunas antiguas');
        $formato = (string) ($in['formato'] ?? '9');
        if (!isset(CVA_FORMATOS[$formato])) falla('Formato de evaluación inválido');
        $nueva = ['id' => bin2hex(random_bytes(5)), 'tipo' => $tipo, 'detalle' => $detalle, 'formato' => $formato,
                  'creada' => date('c'), 'activa' => false, 'mesas' => []];
        array_unshift($d['tareas'], $nueva);
        $id = $nueva['id'];
        break;

    case 'activar':
        if (empty($d['tareas'][$idx]['mesas'])) falla('Agrega al menos una mesa a la tarea antes de activarla');
        $d['tareas'][$idx]['activa'] = true; // puede haber varias activas a la vez
        break;

    case 'desactivar':
        $d['tareas'][$idx]['activa'] = false;
        break;

    case 'eliminar':
        array_splice($d['tareas'], $idx, 1);
        break;

    case 'mesas':
        $mesas = $in['mesas'] ?? null;
        if (!is_array($mesas) || count($mesas) > CVA_MAX_MESAS) falla('Máximo ' . CVA_MAX_MESAS . ' mesas por tarea');
        $limpias = []; $vistas = [];
        $previos = []; // datos del lote ya registrados (se conservan al editar las mesas)
        foreach (($d['tareas'][$idx]['mesas'] ?? []) as $pm) if (!empty($pm['datos'])) $previos[(string) $pm['mesa']] = $pm['datos'];
        foreach ($mesas as $m) {
            $num = trim((string) ($m['mesa'] ?? ''));
            $muestras = $m['muestras'] ?? null;
            if ($num === '' || mb_strlen($num) > 40) falla('Número de mesa inválido');
            if (isset($vistas[$num])) falla("La mesa $num está repetida");
            if (!is_array($muestras) || count($muestras) < 1 || count($muestras) > CVA_MAX_MUESTRAS)
                falla("La mesa $num debe tener entre 1 y " . CVA_MAX_MUESTRAS . ' muestras');
            $vistas[$num] = true;
            $muestras = array_values($muestras);
            $tz = $m['tazas'] ?? 5;
            $tazas = [];
            foreach ($muestras as $i => $_) {
                $v = (int) (is_array($tz) ? ($tz[$i] ?? 5) : $tz);
                if ($v < 1 || $v > CVA_MAX_TAZAS) falla("Mesa $num: cada muestra debe tener entre 1 y " . CVA_MAX_TAZAS . ' tazas');
                $tazas[] = $v;
            }
            $fila = ['mesa' => $num, 'muestras' => array_map(function ($x) { return mb_substr(trim((string) $x), 0, 80); }, $muestras), 'tazas' => $tazas];
            if (isset($previos[$num])) $fila['datos'] = array_slice(array_values($previos[$num]), 0, count($muestras));
            $limpias[] = $fila;
        }
        if (!$limpias && !empty($d['tareas'][$idx]['activa'])) falla('La tarea activa debe tener al menos una mesa. Desactívala primero.');
        $d['tareas'][$idx]['mesas'] = $limpias;
        break;

    default:
        falla('Acción desconocida');
}

if (!cva_guardar_tareas($d)) responder(500, ['ok' => false, 'error' => 'No se pudo guardar en el servidor']);
responder(200, ['ok' => true, 'id' => $id, 'tareas' => $d['tareas']]);
