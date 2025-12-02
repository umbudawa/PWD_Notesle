<?php
require_once __DIR__.'/init.php';
$user = auth_user(true);

$method = $_SERVER['REQUEST_METHOD'];

// support _method override (POST -> PUT/PATCH/DELETE)
if ($method === 'POST' && isset($_POST['_method'])) {
  $method = strtoupper($_POST['_method']);
}

// auto purge trash > 7 hari
$pdo->prepare("
  DELETE FROM notes
  WHERE user_id = :uid
    AND status = 'trashed'
    AND trashed_at IS NOT NULL
    AND trashed_at < (NOW() - INTERVAL 7 DAY)
")->execute([':uid'=>$user['id']]);

/* ===================== GET ===================== */
if ($method === 'GET') {
  $status = $_GET['status'] ?? 'active';
  if (!in_array($status, ['active','archived','trashed'])) $status = 'active';

  $st = $pdo->prepare("
    SELECT *
    FROM notes
    WHERE user_id=:uid AND status=:st
    ORDER BY id DESC
  ");
  $st->execute([':uid'=>$user['id'], ':st'=>$status]);
  respond_json($st->fetchAll());
}

/* ===================== POST (create) ===================== */
if ($method === 'POST') {
  $in = get_json_body();
  $title = trim($in['title'] ?? '');
  $body  = trim($in['body'] ?? '');
  $lat   = $in['lat'] ?? null;
  $lng   = $in['lng'] ?? null;
  $color = $in['color'] ?? null;

  if (!$title || !$body) respond_json(['error'=>'Data tidak lengkap'],400);

  $st = $pdo->prepare("
    INSERT INTO notes(user_id,title,body,lat,lng,color,status,created_at)
    VALUES(:u,:t,:b,:lat,:lng,:c,'active',NOW())
  ");
  $st->execute([
    ':u'=>$user['id'],
    ':t'=>$title,
    ':b'=>$body,
    ':lat'=>$lat ?: null,
    ':lng'=>$lng ?: null,
    ':c'=>$color
  ]);

  respond_json(['message'=>'Note dibuat']);
}

/* ===================== PUT (update) ===================== */
if ($method === 'PUT') {
  $id = $_GET['id'] ?? null;
  if (!$id) respond_json(['error'=>'ID tidak ditemukan'],400);

  $title = trim($_POST['title'] ?? '');
  $body  = trim($_POST['body'] ?? '');
  if(!$title || !$body) respond_json(['error'=>'Judul dan isi wajib'],400);

  $st = $pdo->prepare("
    UPDATE notes
    SET title=:t, body=:b
    WHERE id=:id AND user_id=:uid AND status!='trashed'
  ");
  $st->execute([
    ':t'=>$title, ':b'=>$body,
    ':id'=>$id, ':uid'=>$user['id']
  ]);

  if ($st->rowCount()===0)
    respond_json(['error'=>'Catatan tidak ditemukan / di trash'],404);

  respond_json(['message'=>'Catatan berhasil diupdate']);
}

/* ===================== DELETE (soft delete -> trash) ===================== */
if ($method === 'DELETE') {
  $id = $_GET['id'] ?? null;
  if (!$id) respond_json(['error'=>'ID tidak ditemukan'],400);

  $st = $pdo->prepare("
    UPDATE notes
    SET status='trashed', trashed_at=NOW()
    WHERE id=:id AND user_id=:uid
  ");
  $st->execute([':id'=>$id, ':uid'=>$user['id']]);

  if ($st->rowCount()===0)
    respond_json(['error'=>'Catatan tidak ditemukan'],404);

  respond_json(['message'=>'Masuk ke sampah']);
}

/* ===================== PATCH (actions) ===================== */
if ($method === 'PATCH') {
  $id = $_GET['id'] ?? null;
  $action = $_GET['action'] ?? '';
  if (!$id) respond_json(['error'=>'ID tidak ditemukan'],400);

  if ($action === 'archive') {
    $st = $pdo->prepare("
      UPDATE notes SET status='archived', archived_at=NOW()
      WHERE id=:id AND user_id=:uid AND status='active'
    ");
    $st->execute([':id'=>$id, ':uid'=>$user['id']]);
    respond_json(['message'=>'Diarsipkan']);
  }

  if ($action === 'unarchive') {
    $st = $pdo->prepare("
      UPDATE notes SET status='active', archived_at=NULL
      WHERE id=:id AND user_id=:uid AND status='archived'
    ");
    $st->execute([':id'=>$id, ':uid'=>$user['id']]);
    respond_json(['message'=>'Dikembalikan ke catatan']);
  }

  if ($action === 'restore') {
    $st = $pdo->prepare("
      UPDATE notes SET status='active', trashed_at=NULL
      WHERE id=:id AND user_id=:uid AND status='trashed'
    ");
    $st->execute([':id'=>$id, ':uid'=>$user['id']]);
    respond_json(['message'=>'Restore berhasil']);
  }

  if ($action === 'purge') {
    $st = $pdo->prepare("
      DELETE FROM notes
      WHERE id=:id AND user_id=:uid AND status='trashed'
    ");
    $st->execute([':id'=>$id, ':uid'=>$user['id']]);
    respond_json(['message'=>'Hapus permanen']);
  }

  respond_json(['error'=>'Action tidak valid'],400);
}

respond_json(['error'=>'Method not allowed'],405);
