const token = localStorage.getItem('notes_token');
if (!token) location.href = 'index.html';

async function apiFetch(path, opts = {}) {
  opts.headers = opts.headers || {};
  opts.headers['Authorization'] = 'Bearer ' + token;

  const res = await fetch(path, opts);
  const data = await res.json().catch(() => ({}));

  if (res.status === 401) {
    alert(data.error || "Sesi habis / belum login. Silakan login ulang.");
    localStorage.removeItem('notes_token');
    location.href = 'index.html';
    return null;
  }

  if (res.status === 403) {
    alert(data.error || "Akses Ditolak: Anda bukan Admin!");
    location.href = 'app.html';
    return null;
  }

  if (!res.ok) throw data;
  return data;
}

async function loadDashboard() {
  try {
    const data = await apiFetch('api/admin.php');
    if (!data) return;

    document.getElementById('countUsers').textContent = data.count_users ?? 0;
    document.getElementById('countNotes').textContent = data.count_notes ?? 0;

    document.getElementById('usersTable').innerHTML =
      (data.users || []).map(u => `
        <tr>
          <td>${u.username}</td>
          <td>${u.email}</td>
          <td>${u.notes_count}</td>
        </tr>
      `).join('') || `<tr><td colspan="3" class="small">Tidak ada user.</td></tr>`;

    document.getElementById('notesTable').innerHTML =
      (data.latest_notes || []).map(n => `
        <tr>
          <td>${n.username}</td>
          <td>${n.title}</td>
          <td>${n.created_at}</td>
        </tr>
      `).join('') || `<tr><td colspan="3" class="small">Tidak ada catatan.</td></tr>`;

  } catch (err) {
    alert(err?.error || "Gagal memuat dashboard admin.");
    console.error(err);
  }
}

window.loadDashboard = loadDashboard;

document.getElementById('logoutBtn').addEventListener('click', () => {
  localStorage.removeItem('notes_token');
  location.href = 'index.html';
});

loadDashboard();
