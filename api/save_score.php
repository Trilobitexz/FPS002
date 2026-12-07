<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST') {
    http_response_code(405);
    header('Allow: POST');
    echo json_encode(['status' => 'error', 'message' => '不支援的請求方式'], JSON_UNESCAPED_UNICODE);
    exit;
}

$contentType = strtolower(trim(explode(';', $_SERVER['CONTENT_TYPE'] ?? '')[0]));
if ($contentType !== 'application/json') {
    http_response_code(415);
    echo json_encode(['status' => 'error', 'message' => '請使用 JSON 格式'], JSON_UNESCAPED_UNICODE);
    exit;
}

try {
    $data = json_decode(file_get_contents('php://input'), false, 512, JSON_THROW_ON_ERROR);
} catch (JsonException $e) {
    http_response_code(400);
    echo json_encode(['status' => 'error', 'message' => '資料格式錯誤'], JSON_UNESCAPED_UNICODE);
    exit;
}

$name = is_object($data) && is_string($data->player_name ?? null)
    ? trim($data->player_name)
    : '';
$name = preg_replace('/[\x00-\x1F\x7F]/u', '', $name) ?? '';
$score = is_object($data) && is_int($data->score ?? null) ? $data->score : null;
$level = is_object($data) && is_int($data->level ?? null) ? $data->level : null;

if (
    preg_match('/\A.{1,15}\z/us', $name) !== 1
    || $score === null || $score < 0 || $score > 2147483647
    || $level === null || $level < 1 || $level > 2147483647
) {
    http_response_code(422);
    echo json_encode(['status' => 'error', 'message' => '玩家名稱或成績資料無效'], JSON_UNESCAPED_UNICODE);
    exit;
}

require __DIR__ . '/db.php';

try {
    $stmt = $pdo->prepare(
        'INSERT INTO leaderboard (player_name, score, level)
         VALUES (:name, :score, :level)'
    );
    $stmt->execute([
        'name' => $name,
        'score' => $score,
        'level' => $level,
    ]);

    echo json_encode(['status' => 'success', 'message' => '戰績已上傳'], JSON_UNESCAPED_UNICODE);
} catch (Throwable $e) {
    error_log('Leaderboard write failed: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => '戰績暫時無法儲存'], JSON_UNESCAPED_UNICODE);
}
