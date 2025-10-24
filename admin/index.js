// admin.js - gerencia cadastros via localStorage (robusto)
// Coloque este arquivo na mesma pasta do admin.html

(function(){
  const STORAGE_KEY = 'users'; // ajuste se sua app usar outra chave

  // helpers
  function loadUsers(){
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'); }
    catch (err) { console.error('Erro parse localStorage:', err); return []; }
  }
  function saveUsers(list){ localStorage.setItem(STORAGE_KEY, JSON.stringify(list)); }
  function genId(){ return Date.now().toString(36) + Math.random().toString(36).slice(2,7); }
  function escapeHtml(str){ return String(str || '').replace(/[&<>"']/g, s => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s])); }

  // DOM refs
  const tbody = document.querySelector('#tbl tbody');
  const btnNew = document.getElementById('btnNew');
  const btnClearAll = document.getElementById('btnClearAll');
  const btnExport = document.getElementById('btnExport');

  const modalBg = document.getElementById('modalBg');
  const modalTitle = document.getElementById('modalTitle');
  const fUsername = document.getElementById('fUsername');
  const fEmail = document.getElementById('fEmail');
  const fPassword = document.getElementById('fPassword');
  const btnSave = document.getElementById('btnSave');
  const btnCancel = document.getElementById('btnCancel');

  if (!tbody) { console.error('admin.js: tbody não encontrado.'); }

  // Corrige cadastros antigos sem id e salva se necessário
  function normalizeIds(){
    const list = loadUsers();
    let changed = false;
    for (let u of list){
      if (!u.id){ u.id = genId(); changed = true; }
    }
    if (changed) { saveUsers(list); console.info('admin.js: ids gerados automaticamente.'); }
    return list;
  }

  function render(){
    if (!tbody) return;
    let list = normalizeIds();
    tbody.innerHTML = '';
    if (!list || list.length === 0){
      const tr = document.createElement('tr');
      tr.innerHTML = `<td colspan="5" style="text-align:center;color:#666">Nenhum cadastro encontrado</td>`;
      tbody.appendChild(tr);
      return;
    }
    list.forEach(u => {
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${escapeHtml(u.id || '')}</td>
        <td>${escapeHtml(u.username || '')}</td>
        <td>${escapeHtml(u.email || '')}</td>
        <td>${escapeHtml(u.password || '')}</td>
        <td class="actions">
          <button data-id="${u.id}" class="edit" type="button">Editar</button>
          <button data-id="${u.id}" class="del" type="button">Apagar</button>
        </td>`;
      tbody.appendChild(tr);
    });
  }

  // Modal helpers
  function openModal(asEdit=false){
    modalBg.style.display = 'flex';
    modalBg.setAttribute('aria-hidden','false');
    setTimeout(()=> fUsername && fUsername.focus(), 10);
  }
  function closeModal(){
    modalBg.style.display = 'none';
    modalBg.setAttribute('aria-hidden','true');
    editId = null;
  }

  // Evento: Novo
  if (btnNew) {
    btnNew.addEventListener('click', () => {
      editId = null;
      if (modalTitle) modalTitle.textContent = 'Novo cadastro';
      if (fUsername) fUsername.value = '';
      if (fEmail) fEmail.value = '';
      if (fPassword) fPassword.value = '';
      openModal();
    });
  }

  if (btnCancel) {
    btnCancel.addEventListener('click', () => closeModal());
  }

  let editId = null;

  if (btnSave) {
    btnSave.addEventListener('click', () => {
      const username = (fUsername?.value || '').trim();
      const email = (fEmail?.value || '').trim();
      const password = fPassword?.value || '';

      if (!username || !email) {
        alert('Preencha pelo menos usuário e e-mail.');
        return;
      }

      const list = loadUsers();
      if (editId) {
        const idx = list.findIndex(x => x.id === editId);
        if (idx > -1) {
          list[idx].username = username;
          list[idx].email = email;
          list[idx].password = password;
        } else {
          alert('Registro não encontrado (id inválido).');
        }
      } else {
        const id = genId();
        list.push({ id, username, email, password });
      }

      saveUsers(list);
      closeModal();
      render();
    });
  }

  // Delegation na tabela
  if (tbody) {
    tbody.addEventListener('click', (e) => {
      const target = e.target;
      const id = target.dataset?.id;
      if (target.classList.contains('edit')) {
        const list = loadUsers();
        const item = list.find(x => x.id === id);
        if (!item) return alert('Registro não encontrado');
        editId = id;
        if (modalTitle) modalTitle.textContent = 'Editar cadastro';
        if (fUsername) fUsername.value = item.username || '';
        if (fEmail) fEmail.value = item.email || '';
        if (fPassword) fPassword.value = item.password || '';
        openModal(true);
      }
      if (target.classList.contains('del')) {
        if (!confirm('Apagar esse cadastro?')) return;
        let list = loadUsers();
        list = list.filter(x => x.id !== id);
        saveUsers(list);
        render();
      }
    });
  }

  if (btnClearAll) {
    btnClearAll.addEventListener('click', async () => {
      const dataConfirm = btnClearAll.getAttribute('data-confirm') || 'Apagar todos?';
      if (!confirm(dataConfirm)) return;
      if (!confirm('Última confirmação: realmente deseja apagar TODOS os cadastros e dados locais deste navegador?')) return;
      await clearAllSiteData({ keysToRemove: ['users','storeGames','loggedUser','games'] });
      render();
    });
  }

  if (btnExport) {
    btnExport.addEventListener('click', () => {
      const list = loadUsers();
      if (!list || list.length === 0) return alert('Sem cadastros para exportar.');
      const csv = [
        ['id','username','email','password'],
        ...list.map(u => [u.id, u.username, u.email, u.password])
      ].map(row => row.map(cell => `"${String(cell).replace(/"/g,'""')}"`).join(',')).join('\n');

      const blob = new Blob([csv], {type:'text/csv;charset=utf-8;'});
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = 'cadastros.csv'; document.body.appendChild(a); a.click();
      a.remove(); URL.revokeObjectURL(url);
    });
  }

  // init
  render();

  // --- limpeza completa do "site data" (localStorage, indexedDB, caches, service workers) ---
  async function clearAllSiteData(options = { keysToRemove: ['users','storeGames','loggedUser','games'] }) {
    const log = [];
    try {
      // 1) remover chaves específicas do localStorage
      if (Array.isArray(options.keysToRemove)) {
        options.keysToRemove.forEach(k => {
          if (localStorage.getItem(k) !== null) {
            localStorage.removeItem(k);
            log.push(`localStorage: removed key "${k}"`);
          } else {
            log.push(`localStorage: key "${k}" not present`);
          }
        });
      }

      // 2) limpar sessionStorage
      try {
        sessionStorage.clear();
        log.push('sessionStorage: cleared');
      } catch (err) { log.push('sessionStorage.clear() falhou: ' + (err && err.message)); }

      // 3) CacheStorage (caches API)
      try {
        if (window.caches && typeof caches.keys === 'function') {
          const cacheNames = await caches.keys();
          for (const cn of cacheNames) {
            await caches.delete(cn);
            log.push(`CacheStorage: deleted cache "${cn}"`);
          }
        } else { log.push('CacheStorage: não suportado neste navegador'); }
      } catch (err) { log.push('CacheStorage delete erro: ' + (err && err.message)); }

      // 4) Service Workers: unregister
      try {
        if (navigator.serviceWorker && navigator.serviceWorker.getRegistrations) {
          const regs = await navigator.serviceWorker.getRegistrations();
          for (const r of regs) {
            await r.unregister();
            log.push('ServiceWorker: unregistered one registration');
          }
        } else { log.push('ServiceWorker API não suportada ou sem registros.'); }
      } catch (err) { log.push('ServiceWorker unregister erro: ' + (err && err.message)); }

      // 5) IndexedDB: listar e deletar DBs (se API suportada)
      try {
        if (indexedDB && indexedDB.databases) {
          const dbs = await indexedDB.databases();
          for (const dbInfo of dbs) {
            const name = dbInfo.name;
            if (name) {
              await new Promise((res) => {
                const req = indexedDB.deleteDatabase(name);
                req.onsuccess = () => { log.push(`IndexedDB: deleted "${name}"`); res(); };
                req.onerror = () => { log.push(`IndexedDB: failed delete "${name}"`); res(); };
                req.onblocked = () => { log.push(`IndexedDB: delete blocked "${name}"`); res(); };
              });
            }
          }
        } else {
          const common = ['GameVaultDB','gamedb','firebaseLocalStorageDb'];
          for (const n of common) {
            await new Promise((res) => {
              const req = indexedDB.deleteDatabase(n);
              req.onsuccess = () => { log.push(`IndexedDB: deleted (fallback) "${n}"`); res(); };
              req.onerror = () => { log.push(`IndexedDB: cannot delete (fallback) "${n}"`); res(); };
              req.onblocked = () => { log.push(`IndexedDB: blocked (fallback) "${n}"`); res(); };
            });
          }
        }
      } catch (err) { log.push('IndexedDB delete erro: ' + (err && err.message)); }

      // 6) cookies visíveis
      try {
        const cookies = document.cookie.split(';').map(c => c.trim()).filter(Boolean);
        for (const c of cookies) {
          const name = c.split('=')[0];
          document.cookie = `${name}=; Max-Age=0;path=/;`;
        }
        log.push('cookies: cookies visíveis removidos (HttpOnly não podem ser removidos via JS)');
      } catch (err) { log.push('cookies clear erro: ' + (err && err.message)); }

      // log e reload
      console.group('Admin: clearAllSiteData log'); log.forEach(l => console.log(l)); console.groupEnd();
      alert('Limpeza concluída. A página será recarregada.');
      setTimeout(() => location.reload(), 250);
    } catch (err) {
      console.error('clearAllSiteData erro:', err);
      alert('Erro ao limpar: ' + (err && err.message));
    }
  }

  // fechar modal ao clicar fora
  modalBg.addEventListener('click', (e) => { if (e.target === modalBg) closeModal(); });
  // Esc para fechar modal
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modalBg.style.display === 'flex') closeModal(); });

  // debug
  console.info('index.js iniciado — STORAGE_KEY =', STORAGE_KEY);
  console.info('localStorage users (preview):', JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]'));
})();
