<?php
/* Entrega las tareas activas y sus mesas como JavaScript. index.html lo carga antes de config.js.
   Al admin le entrega además la lista completa de tareas. */
require __DIR__ . '/lib.php';
cva_sin_cache();
header('Content-Type: application/javascript; charset=utf-8');

$flags = JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT;
$d = cva_leer_tareas();
$pub = ['tareas' => array_map(function ($t) {
    return ['id' => $t['id'], 'tipo' => $t['tipo'], 'detalle' => $t['detalle'], 'creada' => $t['creada'], 'formato' => $t['formato'] ?? '9', 'mesas' => $t['mesas']];
}, cva_tareas_activas($d))];
echo 'var CVA_CONFIG = ' . json_encode($pub, $flags) . ";\n";
echo 'var CVA_ADMIN = ' . (cva_es_admin() ? json_encode(['token' => cva_token(), 'tareas' => $d['tareas']], $flags) : 'null') . ";\n";
