<?php
require_once __DIR__.'/init.php';
$user = auth_user(true);
if($user['role']!=='admin') respond_json(['error'=>'Forbidden'],403);

$countUsers = $pdo->query("SELECT COUNT(*) c FROM users")->fetch()['c'];
$countNotes = $pdo->query("SELECT COUNT(*) c FROM notes")->fetch()['c'];

$users = $pdo->query("
  SELECT u.username, u.email, COUNT(n.id) notes_count
  FROM users u
  LEFT JOIN notes n ON n.user_id=u.id
  GROUP BY u.id
  ORDER BY u.id DESC
")->fetchAll();

$latestNotes = $pdo->query("
  SELECT u.username, n.title, n.created_at
  FROM notes n JOIN users u ON u.id=n.user_id
  ORDER BY n.id DESC LIMIT 10
")->fetchAll();

respond_json([
  'count_users'=>(int)$countUsers,
  'count_notes'=>(int)$countNotes,
  'users'=>$users,
  'latest_notes'=>$latestNotes
]);
