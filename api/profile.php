<?php
require_once __DIR__.'/init.php';
$user = auth_user(true);

$method = $_SERVER['REQUEST_METHOD'];

if($method==='GET'){
  respond_json([
    'id'=>$user['id'],
    'username'=>$user['username'],
    'email'=>$user['email'],
    'photo'=>$user['photo']
  ]);
}

if($method==='POST'){
  $username = $_POST['username'] ?? $user['username'];
  $photoName = $user['photo'];

  if(!empty($_FILES['photo']['name'])){
    $ext = pathinfo($_FILES['photo']['name'], PATHINFO_EXTENSION);
    $photoName = $user['id'].'_'.time().'.'.$ext;
    move_uploaded_file($_FILES['photo']['tmp_name'], __DIR__."/../uploads/".$photoName);
  }

  $st=$pdo->prepare("UPDATE users SET username=:u, photo=:p WHERE id=:id");
  $st->execute([':u'=>$username,':p'=>$photoName,':id'=>$user['id']]);
  respond_json(['message'=>'Profile updated','photo'=>$photoName]);
}

respond_json(['error'=>'Method not allowed'],405);
