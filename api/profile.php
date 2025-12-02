<?php
require_once __DIR__ . '/init.php';
$user = auth_user(true); // wajib login
$uid  = $user['id'];

$method = $_SERVER['REQUEST_METHOD'];
$action = $_GET['action'] ?? null;

/**
 * Hitung base path project.
 * Contoh:
 *  SCRIPT_NAME = /proyek_notes/api/profile.php
 *  base = /proyek_notes
 */
$base = dirname($_SERVER['SCRIPT_NAME']); // /proyek_notes/api
$base = str_replace('/api', '', $base);   // /proyek_notes

/* ================== GET PROFILE ================== */
if ($method === 'GET') {
  $st = $pdo->prepare("SELECT id, username, email, photo, created_at FROM users WHERE id=:id");
  $st->execute([':id' => $uid]);
  $u = $st->fetch();

  if (!$u) respond_json(['error' => 'User tidak ditemukan'], 404);

  // avatar_url harus sesuai base project
  $u['avatar_url'] = $u['photo'] ? $base . "/uploads/" . $u['photo'] : null;

  respond_json($u);
}

/* ================== REMOVE AVATAR ================== */
if ($method === 'POST' && $action === 'remove_photo') {

  // ambil foto lama
  $st = $pdo->prepare("SELECT photo FROM users WHERE id=:id");
  $st->execute([':id' => $uid]);
  $oldPhoto = $st->fetchColumn();

  // hapus file lama kalau ada
  if ($oldPhoto) {
    $filePath = __DIR__ . "/../uploads/" . $oldPhoto;
    if (is_file($filePath)) @unlink($filePath);
  }

  // set NULL di DB
  $pdo->prepare("UPDATE users SET photo=NULL WHERE id=:id")
      ->execute([':id' => $uid]);

  respond_json([
    "message" => "Foto profil dihapus",
    "avatar_url" => null
  ]);
}

/* ================== UPDATE PROFILE ================== */
if ($method === 'POST' && !$action) {

  $username = trim($_POST['username'] ?? '');
  $email    = trim($_POST['email'] ?? '');
  $password = trim($_POST['password'] ?? '');

  if (!$username || !$email) {
    respond_json(['error' => 'Username dan email wajib diisi'], 400);
  }

  if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
    respond_json(['error' => 'Format email tidak valid'], 400);
  }

  // ambil foto lama (buat dipakai kalau user tidak upload baru)
  $stOld = $pdo->prepare("SELECT photo FROM users WHERE id=:id");
  $stOld->execute([':id' => $uid]);
  $oldPhoto = $stOld->fetchColumn();

  $newPhotoName = null;

  // ===== Upload avatar baru jika ada =====
  if (isset($_FILES['avatar']) && $_FILES['avatar']['error'] === UPLOAD_ERR_OK) {
    $tmp  = $_FILES['avatar']['tmp_name'];
    $orig = $_FILES['avatar']['name'];

    $ext = strtolower(pathinfo($orig, PATHINFO_EXTENSION));
    $allowed = ['jpg','jpeg','png','webp'];

    if (!in_array($ext, $allowed)) {
      respond_json(['error' => 'Format foto harus jpg/png/webp'], 400);
    }

    // bikin nama file unik
    $newPhotoName = "user{$uid}_" . time() . "." . $ext;

    $uploadDir = __DIR__ . "/../uploads";
    if (!is_dir($uploadDir)) mkdir($uploadDir, 0777, true);

    $dest = $uploadDir . "/" . $newPhotoName;
    if (!move_uploaded_file($tmp, $dest)) {
      respond_json(['error' => 'Gagal menyimpan file foto'], 500);
    }

    // hapus foto lama setelah upload baru sukses
    if ($oldPhoto) {
      $oldPath = $uploadDir . "/" . $oldPhoto;
      if (is_file($oldPath)) @unlink($oldPath);
    }
  }

  // ===== Build update fields =====
  $fields = [
    "username" => $username,
    "email"    => $email,
  ];

  if ($newPhotoName) {
    $fields["photo"] = $newPhotoName;
  }

  if ($password) {
    $fields["password_hash"] = password_hash($password, PASSWORD_DEFAULT);
  }

  // susun SET query dinamis
  $setParts = [];
  $params = [":id" => $uid];

  foreach ($fields as $col => $val) {
    $setParts[] = "$col=:$col";
    $params[":$col"] = $val;
  }

  $sql = "UPDATE users SET " . implode(", ", $setParts) . " WHERE id=:id";
  $st = $pdo->prepare($sql);
  $st->execute($params);

  // kalau user tidak upload baru, tetap pakai foto lama
  $currentPhoto = $newPhotoName ?: $oldPhoto;

  respond_json([
    "message"    => "Profil berhasil diperbarui",
    "photo"      => $newPhotoName,
    "avatar_url" => $currentPhoto ? $base . "/uploads/" . $currentPhoto : null
  ]);
}

respond_json(['error' => 'Method not allowed'], 405);
