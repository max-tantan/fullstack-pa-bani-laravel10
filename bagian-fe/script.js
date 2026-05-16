const API_URL = 'http://localhost:8000/api';

// ── Cached DOM References ──────────────────────────────────────
const DOM = {
  postList:     document.getElementById('post-list'),
  pagination:   document.getElementById('pagination'),
  toolbarTitle: document.getElementById('toolbar-title'),
  formModal:    document.getElementById('formModal'),
  detailModal:  document.getElementById('detailModal'),
  postForm:     document.getElementById('postForm'),
  postId:       document.getElementById('postId'),
  formTitle:    document.getElementById('form-title'),
  submitBtn:    document.getElementById('submitBtn'),
  titleInput:   document.getElementById('title'),
  contentInput: document.getElementById('content'),
  imageInput:   document.getElementById('image'),
  preview:      document.getElementById('preview'),
  detailTitle:  document.getElementById('detail-title'),
  detailBody:   document.getElementById('detail-body'),
  toast:        document.getElementById('toast'),
  btnCreate:    document.getElementById('btnCreate'),
};

let currentPage = 1;
let editingId = null;
let toastTimer = null;

// ── Utilities ──────────────────────────────────────────────────

/** Escape HTML to prevent XSS */
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

/** Show toast notification */
function toast(msg, type = 'success') {
  clearTimeout(toastTimer);
  DOM.toast.textContent = msg;
  DOM.toast.className = `toast ${type} show`;
  toastTimer = setTimeout(() => DOM.toast.classList.remove('show'), 3000);
}

/** Fetch wrapper with HTTP status check */
async function apiFetch(url, options = {}) {
  const res = await fetch(url, options);
  const json = await res.json();
  if (!res.ok && !json.status) {
    const errMsg = json.message
      || (json.data ? Object.values(json.data).flat().join(', ') : null)
      || `HTTP ${res.status}`;
    throw new Error(errMsg);
  }
  return json;
}

// ── Modal Management ───────────────────────────────────────────

function openModal(id) {
  document.getElementById(id).classList.add('active');
}

function closeModal(id) {
  document.getElementById(id).classList.remove('active');
}

// Close modal on overlay click (outside the modal content)
document.querySelectorAll('.modal-overlay').forEach(overlay => {
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      overlay.classList.remove('active');
    }
  });
});

// Close modal buttons via data-close attribute
document.querySelectorAll('[data-close]').forEach(btn => {
  btn.addEventListener('click', () => closeModal(btn.dataset.close));
});

// Close modal on Escape key
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    document.querySelectorAll('.modal-overlay.active').forEach(m => {
      m.classList.remove('active');
    });
  }
});

// ── CRUD Operations ────────────────────────────────────────────

function openCreate() {
  editingId = null;
  DOM.postForm.reset();
  DOM.postId.value = '';
  DOM.formTitle.textContent = 'Tambah Post';
  DOM.submitBtn.textContent = 'Simpan';
  DOM.preview.style.display = 'none';
  openModal('formModal');
}

async function openEdit(id) {
  editingId = id;
  try {
    const json = await apiFetch(`${API_URL}/posts/${id}`);
    if (!json.status) return toast('Gagal memuat data', 'error');
    const post = json.data;
    DOM.postId.value = post.id;
    DOM.titleInput.value = post.title;
    DOM.contentInput.value = post.content;
    DOM.formTitle.textContent = 'Edit Post';
    DOM.submitBtn.textContent = 'Update';
    if (post.image) {
      DOM.preview.src = post.image;
      DOM.preview.style.display = 'block';
    } else {
      DOM.preview.style.display = 'none';
    }
    openModal('formModal');
  } catch (e) {
    toast('Gagal memuat data: ' + e.message, 'error');
  }
}

async function openDetail(id) {
  try {
    const json = await apiFetch(`${API_URL}/posts/${id}`);
    if (!json.status) return toast('Post tidak ditemukan', 'error');
    const post = json.data;
    DOM.detailTitle.textContent = post.title;

    // Build detail body safely (escaped content)
    DOM.detailBody.innerHTML = '';

    if (post.image) {
      const img = document.createElement('img');
      img.src = post.image;
      img.alt = post.title;
      img.className = 'detail-img';
      img.onerror = () => { img.style.display = 'none'; };
      DOM.detailBody.appendChild(img);
    }

    const contentDiv = document.createElement('div');
    contentDiv.className = 'detail-content';
    // Split by newlines and add text safely
    const lines = post.content.split('\n');
    lines.forEach((line, i) => {
      contentDiv.appendChild(document.createTextNode(line));
      if (i < lines.length - 1) {
        contentDiv.appendChild(document.createElement('br'));
      }
    });
    DOM.detailBody.appendChild(contentDiv);

    const meta = document.createElement('div');
    meta.className = 'post-meta';
    meta.style.marginTop = '12px';
    meta.textContent = 'Dibuat: ' + new Date(post.created_at).toLocaleDateString('id-ID', {
      year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit'
    });
    DOM.detailBody.appendChild(meta);

    openModal('detailModal');
  } catch (e) {
    toast('Gagal memuat detail: ' + e.message, 'error');
  }
}

async function deletePost(id) {
  if (!confirm('Yakin ingin menghapus post ini?')) return;
  try {
    const json = await apiFetch(`${API_URL}/posts/${id}`, { method: 'DELETE' });
    if (!json.status) return toast(json.message || 'Gagal menghapus', 'error');
    toast('Post berhasil dihapus!');
    fetchPosts(currentPage);
  } catch (e) {
    toast('Gagal menghapus: ' + e.message, 'error');
  }
}

// ── Form Submit ────────────────────────────────────────────────

DOM.postForm.addEventListener('submit', async function (e) {
  e.preventDefault();

  const id = DOM.postId.value;
  const fd = new FormData();
  fd.append('title', DOM.titleInput.value);
  fd.append('content', DOM.contentInput.value);

  const imageFile = DOM.imageInput.files[0];
  if (imageFile) fd.append('image', imageFile);

  // Disable button to prevent double submit
  DOM.submitBtn.disabled = true;
  const originalText = DOM.submitBtn.textContent;
  DOM.submitBtn.textContent = 'Menyimpan...';

  try {
    let json;
    if (id) {
      fd.append('_method', 'PUT');
      json = await apiFetch(`${API_URL}/posts/${id}`, { method: 'POST', body: fd });
    } else {
      json = await apiFetch(`${API_URL}/posts`, { method: 'POST', body: fd });
    }

    if (!json.status) {
      const errMsg = json.message
        || (json.data ? Object.values(json.data).flat().join(', ') : 'Gagal menyimpan');
      return toast(errMsg, 'error');
    }

    toast(id ? 'Post berhasil diupdate!' : 'Post berhasil ditambahkan!');
    closeModal('formModal');
    fetchPosts(currentPage);
  } catch (e) {
    toast('Gagal menyimpan: ' + e.message, 'error');
  } finally {
    DOM.submitBtn.disabled = false;
    DOM.submitBtn.textContent = originalText;
  }
});

// ── Pagination ─────────────────────────────────────────────────

function renderPagination(meta) {
  if (!meta || meta.last_page <= 1) {
    DOM.pagination.innerHTML = '';
    return;
  }

  const current = meta.current_page;
  const last = meta.last_page;
  let html = '';

  // Previous button
  if (meta.prev_page_url) {
    html += `<a href="#" data-page="${current - 1}">«</a>`;
  } else {
    html += `<span class="disabled">«</span>`;
  }

  // Smart pagination with ellipsis
  const pages = buildPageNumbers(current, last);
  pages.forEach(p => {
    if (p === '...') {
      html += `<span class="ellipsis">…</span>`;
    } else if (p === current) {
      html += `<span class="active">${p}</span>`;
    } else {
      html += `<a href="#" data-page="${p}">${p}</a>`;
    }
  });

  // Next button
  if (meta.next_page_url) {
    html += `<a href="#" data-page="${current + 1}">»</a>`;
  } else {
    html += `<span class="disabled">»</span>`;
  }

  DOM.pagination.innerHTML = html;
  DOM.pagination.querySelectorAll('a[data-page]').forEach(a => {
    a.addEventListener('click', e => {
      e.preventDefault();
      fetchPosts(parseInt(a.dataset.page));
    });
  });
}

/** Build page numbers array with ellipsis for large page counts */
function buildPageNumbers(current, last) {
  if (last <= 7) {
    return Array.from({ length: last }, (_, i) => i + 1);
  }

  const pages = [];
  pages.push(1);

  if (current > 3) pages.push('...');

  const start = Math.max(2, current - 1);
  const end = Math.min(last - 1, current + 1);
  for (let i = start; i <= end; i++) {
    pages.push(i);
  }

  if (current < last - 2) pages.push('...');

  pages.push(last);
  return pages;
}

// ── Fetch Posts ─────────────────────────────────────────────────

async function fetchPosts(page = 1) {
  currentPage = page;
  DOM.postList.innerHTML = '<div class="loading">Memuat data...</div>';
  DOM.pagination.innerHTML = '';

  try {
    const json = await apiFetch(`${API_URL}/posts?page=${page}`);

    if (!json.status) {
      DOM.postList.innerHTML = '<div class="empty"><p>Gagal memuat data</p></div>';
      return;
    }

    const data = json.data;
    const posts = data.data || [];

    if (posts.length === 0) {
      DOM.postList.innerHTML = '<div class="empty"><p>Belum ada post</p></div>';
      return;
    }

    // Build post list with escaped content
    DOM.postList.innerHTML = posts.map(post => {
      const safeTitle = escapeHtml(post.title);
      const safeContent = escapeHtml(post.content);
      const dateStr = new Date(post.created_at).toLocaleDateString('id-ID', {
        year: 'numeric', month: 'short', day: 'numeric'
      });
      const imgSrc = post.image
        ? escapeHtml(post.image)
        : "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='80'%3E%3Crect fill='%23e5e7eb' width='80' height='80'/%3E%3C/svg%3E";

      return `
        <div class="post-item">
          <img class="post-thumb" src="${imgSrc}" alt="${safeTitle}"
               onerror="this.src='data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%2280%22 height=%2280%22%3E%3Crect fill=%22%23e5e7eb%22 width=%2280%22 height=%2280%22/%3E%3C/svg%3E'">
          <div class="post-body">
            <h3>${safeTitle}</h3>
            <p>${safeContent}</p>
            <div class="post-meta">${dateStr}</div>
          </div>
          <div class="post-actions">
            <button class="btn btn-sm btn-primary" data-action="detail" data-id="${post.id}">Detail</button>
            <button class="btn btn-sm btn-warning" data-action="edit" data-id="${post.id}">Edit</button>
            <button class="btn btn-sm btn-danger" data-action="delete" data-id="${post.id}">Hapus</button>
          </div>
        </div>
      `;
    }).join('');

    renderPagination(data);
    DOM.toolbarTitle.textContent = `Semua Post (${data.total})`;
  } catch (e) {
    DOM.postList.innerHTML = `<div class="empty"><p>Error: ${escapeHtml(e.message)}</p></div>`;
  }
}

// ── Event Delegation ───────────────────────────────────────────

// Post list action buttons (detail, edit, delete)
DOM.postList.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const id = parseInt(btn.dataset.id);
  const action = btn.dataset.action;
  if (action === 'detail') openDetail(id);
  else if (action === 'edit') openEdit(id);
  else if (action === 'delete') deletePost(id);
});

// Create button
DOM.btnCreate.addEventListener('click', openCreate);

// Image preview on file select
DOM.imageInput.addEventListener('change', function () {
  const file = this.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = e => {
    DOM.preview.src = e.target.result;
    DOM.preview.style.display = 'block';
  };
  reader.readAsDataURL(file);
});

// ── Init ───────────────────────────────────────────────────────
fetchPosts();
