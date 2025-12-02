const token = localStorage.getItem('notes_token');
let currentTab = 'active';
if (!token) location.href = 'index.html';

async function apiFetch(path, opts = {}) {
  opts.headers = opts.headers || {};
  opts.headers['Authorization'] = 'Bearer ' + token;
  if (opts.body && typeof opts.body === 'object' && !(opts.body instanceof FormData)) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(opts.body);
  }
  const res = await fetch(path, opts);
  const data = await res.json().catch(()=>({}));
  if (!res.ok) throw data;
  return data;
}

const themeToggle = document.getElementById('themeToggle');
const savedTheme = localStorage.getItem('theme') || 'dark';
document.documentElement.setAttribute('data-theme', savedTheme);
themeToggle.textContent = savedTheme === 'dark' ? '🌙' : '☀️';
themeToggle?.addEventListener('click', () => {
  const cur = document.documentElement.getAttribute('data-theme');
  const next = cur === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('theme', next);
  themeToggle.textContent = next === 'dark' ? '🌙' : '☀️';
});

const grid = document.getElementById('notesGrid');
const composer = document.querySelector('.composer'); // section input
const titleEl = document.getElementById('noteTitle');
const bodyEl = document.getElementById('noteBody');
const addBtn = document.getElementById('addNoteBtn');
const searchInput = document.getElementById('searchInput');
const gpsBtn = document.getElementById('gpsBtn');
const gpsBadge = document.getElementById('gpsBadge');
const logoutBtn = document.getElementById('logoutBtn');

let notes = [];
let gps = { lat: null, lng: null };
let autosaveTimer = null;

const colors = ['yellow','green','blue','pink','purple'];
function pickColor(){ return colors[Math.floor(Math.random()*colors.length)]; }

function render(list){
  if(!list.length){
    if(currentTab === 'archived'){
      grid.innerHTML = `<div class="small muted">Belum ada catatan yang diarsipkan.</div>`;
    } else if(currentTab === 'trashed'){
      grid.innerHTML = `<div class="small muted">Belum ada catatan di sampah.</div>`;
    } else {
      grid.innerHTML = `<div class="small muted">Belum ada catatan.</div>`;
    }
    return;
  }

  grid.innerHTML = list.map(n => {
    const metaTrash = n.trashed_at
      ? `<span class="small muted">Hapus pada: ${n.trashed_at} (auto hilang 7 hari)</span>`
      : '';

    let actions = '';

    if(currentTab === 'active'){
      actions = `
        <button class="secondary" onclick="openEdit(${n.id}, '${escapeAttr(n.title)}', '${escapeAttr(n.body)}')">Edit</button>
        <button class="secondary" onclick="archiveNote(${n.id})">Arsipkan</button>
        <button class="danger" onclick="deleteNote(${n.id})">Hapus</button>
      `;
    }

    if(currentTab === 'archived'){
      actions = `
        <button class="secondary" onclick="unarchiveNote(${n.id})">Kembalikan</button>
        <button class="danger" onclick="deleteNote(${n.id})">Hapus</button>
      `;
    }

    if(currentTab === 'trashed'){
      actions = `
        <button class="secondary" onclick="restoreNote(${n.id})">Restore</button>
        <button class="danger" onclick="purgeNote(${n.id})">Hapus Permanen</button>
      `;
    }

    return `
      <article class="note ${n.color || ''}">
        <div class="note-title">${escapeHtml(n.title)}</div>
        <div class="note-body">${escapeHtml(n.body)}</div>

        <div class="note-meta">
          ${n.lat && n.lng ? `<span class="badge green">📍 ${Number(n.lat).toFixed(3)}, ${Number(n.lng).toFixed(3)}</span>` : ''}
          <span class="small muted">${n.created_at || ''}</span>
          ${metaTrash}
        </div>

        <div class="note-actions">${actions}</div>
      </article>
    `;
  }).join('');
}

async function loadNotes(){
  // hide composer for archived/trash
  composer.style.display = (currentTab === 'active') ? 'grid' : 'none';

  notes = await apiFetch(`api/notes.php?status=${currentTab}`);
  render(notes);
}
loadNotes();

/* ===================== CREATE ===================== */
addBtn.addEventListener('click', async ()=>{
  if(currentTab !== 'active'){
    alert("Tambah catatan hanya bisa di tab Catatan.");
    return;
  }

  const title = titleEl.value.trim();
  const body = bodyEl.value.trim();
  if(!title || !body){
    alert("Judul & isi wajib diisi!");
    return;
  }

  try{
    const fd = new FormData();
    fd.append("title", title);
    fd.append("body", body);
    fd.append("lat", gps.lat ?? "");
    fd.append("lng", gps.lng ?? "");
    fd.append("color", pickColor());

    const res = await fetch("api/notes.php", {
      method: "POST",
      headers: { "Authorization": "Bearer " + token },
      body: fd
    });

    const data = await res.json();

    if(!res.ok){
      console.error(data);
      alert(data.error || "Gagal simpan note");
      return;
    }

    titleEl.value='';
    bodyEl.value='';
    localStorage.removeItem('draft_title');
    localStorage.removeItem('draft_body');

    gps = {lat:null,lng:null};
    gpsBadge.style.display='none';

    loadNotes();
  }catch(err){
    console.error(err);
    alert("Fetch gagal / server error");
  }
});

/* ===================== AUTOSAVE ===================== */
function autosaveDraft(){
  clearTimeout(autosaveTimer);
  autosaveTimer = setTimeout(()=>{
    localStorage.setItem('draft_title', titleEl.value);
    localStorage.setItem('draft_body', bodyEl.value);
  }, 250);
}
titleEl.addEventListener('input', autosaveDraft);
bodyEl.addEventListener('input', autosaveDraft);
titleEl.value = localStorage.getItem('draft_title') || '';
bodyEl.value = localStorage.getItem('draft_body') || '';

/* ===================== SEARCH ===================== */
searchInput.addEventListener('input', ()=>{
  const q = searchInput.value.toLowerCase();
  const filtered = notes.filter(n =>
    n.title.toLowerCase().includes(q) ||
    n.body.toLowerCase().includes(q)
  );
  render(filtered);
});

/* ===================== GPS ===================== */
gpsBtn.addEventListener('click', ()=>{
  if(!navigator.geolocation){
    alert("Browser tidak support GPS");
    return;
  }
  navigator.geolocation.getCurrentPosition(pos=>{
    gps.lat = pos.coords.latitude;
    gps.lng = pos.coords.longitude;
    gpsBadge.style.display='inline-flex';
  }, ()=>{
    alert("Gagal ambil lokasi");
  });
});

/* ===================== EDIT ===================== */
window.openEdit = (id, title, body)=>{
  document.getElementById('editNoteId').value = id;
  document.getElementById('editNoteTitle').value = title;
  document.getElementById('editNoteBody').value = body;
  bukaModal('editModal');
};
window.bukaModal = (id)=> document.getElementById(id).classList.remove('hide');
window.tutupModal = (id)=> document.getElementById(id).classList.add('hide');

document.getElementById('editForm').addEventListener('submit', async (e)=>{
  e.preventDefault();

  const id = document.getElementById('editNoteId').value;
  const title = document.getElementById('editNoteTitle').value.trim();
  const body = document.getElementById('editNoteBody').value.trim();

  if(!title || !body){
    alert("Judul & isi wajib diisi");
    return;
  }

  const fd = new FormData();
  fd.append("title", title);
  fd.append("body", body);
  fd.append("_method", "PUT");

  const res = await fetch(`api/notes.php?id=${id}`, {
    method: "POST",
    headers: { "Authorization": "Bearer " + token },
    body: fd
  });

  const data = await res.json();
  if(!res.ok){
    alert(data.error || "Gagal update catatan");
    return;
  }

  tutupModal('editModal');
  loadNotes();
});

/* ===================== TABS ===================== */
function setActiveTab(btnId){
  ['tabActive','tabArchived','tabTrash'].forEach(id=>{
    document.getElementById(id).classList.remove('active');
  });
  document.getElementById(btnId).classList.add('active');
}

document.getElementById('tabActive').addEventListener('click', ()=>{
  currentTab='active'; setActiveTab('tabActive'); loadNotes();
});
document.getElementById('tabArchived').addEventListener('click', ()=>{
  currentTab='archived'; setActiveTab('tabArchived'); loadNotes();
});
document.getElementById('tabTrash').addEventListener('click', ()=>{
  currentTab='trashed'; setActiveTab('tabTrash'); loadNotes();
});
setActiveTab('tabActive');

/* ===================== ACTIONS ===================== */
window.deleteNote = async (id)=>{
  if(!confirm("Hapus catatan ini?")) return;

  const fd = new FormData();
  fd.append("_method", "DELETE");

  const res = await fetch(`api/notes.php?id=${id}`, {
    method: "POST",
    headers: { "Authorization": "Bearer " + token },
    body: fd
  });

  const data = await res.json().catch(()=> ({}));
  if(!res.ok){
    alert(data.error || "Gagal hapus catatan");
    return;
  }
  loadNotes();
};

// pakai POST + _method=PATCH supaya stabil di XAMPP
async function patchAction(id, action){
  const fd = new FormData();
  fd.append("_method", "PATCH");
  const res = await fetch(`api/notes.php?id=${id}&action=${action}`, {
    method:"POST",
    headers:{ "Authorization":"Bearer "+token },
    body: fd
  });
  const data = await res.json().catch(()=>({}));
  if(!res.ok) throw data;
  return data;
}

window.archiveNote = async (id)=>{
  await patchAction(id, 'archive');
  loadNotes();
};
window.unarchiveNote = async (id)=>{
  await patchAction(id, 'unarchive');
  loadNotes();
};
window.restoreNote = async (id)=>{
  await patchAction(id, 'restore');
  loadNotes();
};
window.purgeNote = async (id)=>{
  if(!confirm("Hapus permanen? Catatan tidak bisa kembali.")) return;
  await patchAction(id, 'purge');
  loadNotes();
};

/* ===================== LOGOUT ===================== */
logoutBtn.addEventListener('click', ()=>{
  localStorage.removeItem('notes_token');
  location.href='index.html';
});

function escapeHtml(s=''){
  return s.replace(/[&<>"']/g, m=>({
    '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
  }[m]));
}
function escapeAttr(s=''){
  return escapeHtml(s).replace(/\n/g,'\\n');
}
