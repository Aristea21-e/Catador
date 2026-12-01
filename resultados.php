<?php
/* Resultados de una tarea para el admin: lista (JSON) o descarga para Excel (?csv=1). */
require __DIR__ . '/lib.php';
cva_sin_cache();
if (!cva_es_admin()) { http_response_code(401); header('Content-Type: application/json; charset=utf-8'); echo '{"ok":false,"error":"Solo para el admin"}'; exit; }

$tareaId = (string) ($_GET['tarea'] ?? '');
// Une lo nuevo con lo que se guardó antes en grupos aparte (con el nombre único de cada concepto)
function junta(array $a, array $b) {
    $ren = ['Áspera' => 'Áspero', 'Aceitosa' => 'Oleoso', 'Secante' => 'Astringente', 'Metálica' => 'Metálico'];
    return array_values(array_unique(array_merge($a, array_map(function ($x) use ($ren) { return $ren[$x] ?? $x; }, $b))));
}
$CRIT = ['Fragancia', 'Aroma', 'Sabor', 'Post gusto', 'Acidez', 'Dulzor', 'Sensación en boca', 'General'];
$filas = array_values(array_filter(cva_leer_evaluaciones(), function ($e) use ($tareaId) { return $e['tarea'] === $tareaId; }));
foreach ($filas as &$e) { if (!isset($e['muestra'])) { $e['muestra'] = '001'; $e['im'] = 0; } } // registros antiguos
unset($e);
usort($filas, function ($a, $b) {
    return strnatcmp($a['mesa'], $b['mesa']) ?: strcmp($a['muestra'], $b['muestra']) ?: strcmp(mb_strtolower($a['nombre']), mb_strtolower($b['nombre']));
});

if (!empty($_GET['csv'])) {
    $nombreArchivo = 'resultados-' . preg_replace('/[^a-z0-9]+/i', '-', ($filas[0]['tipo'] ?? 'tarea') . '-' . ($filas[0]['detalle'] ?? '')) . '.csv';
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="' . trim($nombreArchivo, '-') . '"');
    $out = fopen('php://output', 'w');
    fwrite($out, "\xEF\xBB\xBF"); // para que Excel lea bien las tildes
    fputcsv($out, array_merge(['Tarea', 'Formato', 'Mesa', 'Muestra', 'Café', 'Catador'], $CRIT, ['Tazas', 'No uniformes', 'Defectuosas', 'Puntaje', 'Comentario', 'Estado',
        'Nivel de tueste', 'Fragancia', 'Aroma', 'Sabor', 'Post gusto (sabores básicos)', 'Gustos predominantes', 'Tipo de acidez', 'Cuerpo y sensación en boca', 'Notas'],
        array_map(function ($c) { return "Notas $c"; }, $CRIT), ['Actualizado']));
    foreach ($filas as $e) {
        $falta = count(array_filter($e['r'], function ($v) { return $v === null; }));
        fputcsv($out, array_merge(
            [trim($e['tipo'] . ' ' . $e['detalle']), (($e['escala'] ?? 9) == 15 ? 'Descriptive Form (1–15)' : 'SCA Score Calculator (1–9)'), $e['mesa'], $e['muestra'], $e['cafe'], $e['nombre']],
            array_map(function ($v) { return $v === null ? '' : $v; }, $e['r']),
            [count($e['tz']), $e['no_uniformes'], $e['defectuosas'], $e['puntaje'] === null ? '' : number_format($e['puntaje'], 2, '.', ''), cva_calidad($e['puntaje']),
             !empty($e['confirmada']) ? 'Confirmada' : ($e['completa'] ? 'Sin confirmar' : "Faltan $falta"),
             implode(', ', $e['d']['tu'] ?? []), implode(', ', array_unique(array_merge($e['d']['fr'], $e['d']['fx'] ?? []))), implode(', ', array_unique(array_merge($e['d']['ar'], $e['d']['fc'] ?? []))), implode(', ', array_unique(array_merge($e['d']['sa'], $e['d']['sc'] ?? []))), implode(', ', $e['d']['pg']), implode(', ', $e['d']['gp'] ?? []),
             implode(', ', junta($e['d']['ac'], $e['d']['ax'] ?? [])), implode(', ', junta($e['d']['bo'], $e['d']['mc'] ?? [])),
             $e['n'] ?? ''],
            array_map(function ($i) use ($e) { return $e['nc'][$i] ?? ''; }, range(0, 7)),
            [date('d/m/Y H:i', strtotime($e['actualizado']))]));
    }
    fclose($out);
    exit;
}
header('Content-Type: application/json; charset=utf-8');
echo json_encode(['ok' => true, 'resultados' => $filas], JSON_UNESCAPED_UNICODE);
