const API_URL = '/api/konnach';

/* ─────────────────────────────────────────────────────────
   OFFLINE-FIRST STORAGE LAYER (KONNACH)
   ───────────────────────────────────────────────────────── */
const LS_K_CLIENTS = 'ziz_k_clients';
const LS_K_TRANS   = 'ziz_k_trans';

function lsGet(key)        { try { return JSON.parse(localStorage.getItem(key) || '[]'); } catch { return []; } }
function lsSet(key, value) { localStorage.setItem(key, JSON.stringify(value)); }
function lsNextId(arr)     { return arr.length ? Math.max(...arr.map(r => r.id || 0)) + 1 : 1; }

// Detect if a real backend is available (same logic as app.js)
let _backendAvailable = null;
async function isBackendAvailable() {
    if (_backendAvailable !== null) return _backendAvailable;
    try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 1500);
        // Ping summary to check availability
        const r = await fetch(`${API_URL}/summary`, { signal: ctrl.signal });
        clearTimeout(t);
        _backendAvailable = r.ok;
    } catch {
        _backendAvailable = false;
    }
    return _backendAvailable;
}

// ── Offline Handlers ──────────────────────────────────────
function lsK_getClients() {
    const clients = lsGet(LS_K_CLIENTS);
    const trans = lsGet(LS_K_TRANS);
    // Calculate balances on the fly
    return clients.map(c => {
        const cTrans = trans.filter(t => t.client_id === c.id);
        const balance = cTrans.reduce((acc, t) => {
            return acc + (t.type === 'gave' ? t.amount : -t.amount);
        }, 0);
        return { ...c, total_balance: balance };
    });
}

function lsK_getSummary() {
    const trans = lsGet(LS_K_TRANS);
    const took = trans.filter(t => t.type === 'took').reduce((acc, t) => acc + t.amount, 0);
    const gave = trans.filter(t => t.type === 'gave').reduce((acc, t) => acc + t.amount, 0);
    return { total_took: took, total_gave: gave };
}

function lsK_getTransactions(clientId) {
    return lsGet(LS_K_TRANS)
        .filter(t => t.client_id === Number(clientId))
        .sort((a,b) => new Date(b.date) - new Date(a.date));
}

function lsK_createClient(payload) {
    const all = lsGet(LS_K_CLIENTS);
    const rec = { ...payload, id: lsNextId(all), created_at: new Date().toISOString() };
    all.push(rec);
    lsSet(LS_K_CLIENTS, all);
    return rec;
}

function lsK_createTransaction(payload) {
    const all = lsGet(LS_K_TRANS);
    const rec = { ...payload, id: lsNextId(all), date: new Date().toISOString() };
    all.push(rec);
    lsSet(LS_K_TRANS, all);
    return rec;
}

function lsK_deleteTransaction(id) {
    const all = lsGet(LS_K_TRANS).filter(t => t.id !== Number(id));
    lsSet(LS_K_TRANS, all);
}

function lsK_deleteClient(id) {
    const allC = lsGet(LS_K_CLIENTS).filter(c => c.id !== Number(id));
    lsSet(LS_K_CLIENTS, allC);
    const allT = lsGet(LS_K_TRANS).filter(t => t.client_id !== Number(id));
    lsSet(LS_K_TRANS, allT);
}

function lsK_clearAll() {
    lsSet(LS_K_CLIENTS, []);
    lsSet(LS_K_TRANS, []);
}

/* ─────────────────────────────────────────────────────────
   UI LOGIC
   ───────────────────────────────────────────────────────── */

let clients = [];
let activeClient = null;
let currentTransType = 'took'; // 'took' or 'gave'

// Initialize
document.addEventListener('DOMContentLoaded', () => {
    loadSummary();
    loadClients();
});

async function loadSummary() {
    try {
        let data;
        if (await isBackendAvailable()) {
            const response = await fetch(`${API_URL}/summary`);
            data = await response.json();
        } else {
            data = lsK_getSummary();
        }
        document.getElementById('summaryTotalTook').innerText = `${(data.total_took || 0).toFixed(1)} درهم`;
        document.getElementById('summaryTotalGave').innerText = `${(data.total_gave || 0).toFixed(1)} درهم`;
    } catch (err) {
        console.error("Summary error:", err);
    }
}

async function loadClients() {
    try {
        if (await isBackendAvailable()) {
            const response = await fetch(`${API_URL}/clients`);
            clients = await response.json();
        } else {
            clients = lsK_getClients();
        }
        renderClients(clients);
    } catch (err) {
        console.error("Load clients error:", err);
    }
}

function renderClients(list) {
    const container = document.getElementById('clientList');
    if (!list || list.length === 0) {
        container.innerHTML = `
            <div style="text-align: center; padding: 40px; color: #94a3b8;">
                <i class="fas fa-users-slash" style="font-size: 3rem; margin-bottom: 15px; opacity: 0.2;"></i>
                <p>لا يوجد زبناء بعد</p>
            </div>
        `;
        return;
    }

    container.innerHTML = list.map(c => `
        <div class="client-item" data-id="${c.id}">
            <div style="display:flex; align-items:center; flex:1; cursor:pointer;" onclick="showDetail(${c.id})">
                <div class="client-avatar">${c.name.charAt(0).toUpperCase()}</div>
                <div class="client-info">
                    <div class="client-name">${c.name}</div>
                    <div class="client-sub">الحساب الحالي</div>
                </div>
                <div class="client-balance">
                    <div class="balance-val ${c.total_balance >= 0 ? 'value-gave' : 'value-took'}">
                        ${Math.abs(c.total_balance).toFixed(1)} درهم
                    </div>
                    <div style="font-size: 0.65rem; color: #94a3b8;">${c.total_balance >= 0 ? 'لي سـال' : 'لي عـطيت'}</div>
                </div>
            </div>
            <button class="btn-del-trans" onclick="event.stopPropagation(); deleteClientById(${c.id}, '${c.name.replace(/'/g, "\\'")}')" title="حذف الزبون" style="margin-right:10px;">
                <i class="fas fa-trash-alt"></i>
            </button>
        </div>
    `).join('');
}

function filterClients() {
    const q = document.getElementById('clientSearch').value.toLowerCase();
    const filtered = clients.filter(c => c.name.toLowerCase().includes(q));
    renderClients(filtered);
}

// --- Detail View ---
async function showDetail(clientId) {
    activeClient = clients.find(c => c.id === clientId);
    if (!activeClient) return;

    document.getElementById('activeClientName').innerText = activeClient.name;
    document.getElementById('activeClientBalance').innerText = `${activeClient.total_balance.toFixed(1)} درهم`;

    document.getElementById('listView').style.display = 'none';
    document.getElementById('detailView').style.display = 'flex';

    loadTransactions(clientId);
}

function hideDetail() {
    activeClient = null;
    document.getElementById('detailView').style.display = 'none';
    document.getElementById('listView').style.display = 'block';
    loadClients(); // Refresh list to update balances
    loadSummary();
}

async function loadTransactions(clientId) {
    const container = document.getElementById('ledgerContent');
    container.innerHTML = '<div style="text-align:center; padding:20px;"><i class="fas fa-spinner fa-spin"></i></div>';

    try {
        let transactions;
        if (await isBackendAvailable()) {
            const response = await fetch(`${API_URL}/transactions/${clientId}`);
            transactions = await response.json();
        } else {
            transactions = lsK_getTransactions(clientId);
        }

        if (!transactions || transactions.length === 0) {
            container.innerHTML = `
                <div style="text-align: center; padding: 40px; color: #94a3b8;">
                    <img src="https://cdn-icons-png.flaticon.com/512/1057/1057210.png" style="width: 80px; opacity: 0.2; margin-bottom:15px;">
                    <p>لا توجد أي معاملة</p>
                </div>
            `;
            return;
        }

        container.innerHTML = transactions.map(t => {
            const isTook = t.type === 'took';
            const date = new Date(t.date || t.created_at);
            const dateStr = `${date.toLocaleDateString('fr-MA')} à ${date.getHours()}:${date.getMinutes().toString().padStart(2, '0')}`;

            return `
                <div class="ledger-item">
                    <div class="ledger-info">
                        <span class="ledger-note">${t.note || (isTook ? 'خدا كريدي' : 'خلص لي')}</span>
                        <span class="ledger-date">${dateStr}</span>
                    </div>
                    <div style="display: flex; align-items: center; gap: 15px;">
                        <div class="ledger-amount ${isTook ? 'value-gave' : 'value-took'}">
                            ${isTook ? '↑' : '↓'} ${t.amount.toFixed(1)} درهم
                        </div>
                        <button class="btn-del-trans" onclick="deleteTransaction(${t.id})" title="حذف">
                            <i class="fas fa-trash-alt"></i>
                        </button>
                    </div>
                </div>
            `;
        }).join('');
    } catch (err) {
        console.error("Load transactions error:", err);
    }
}

async function deleteTransaction(id) {
    if (!confirm('هل أنت متأكد من حذف هذه المعاملة؟')) return;
    try {
        if (await isBackendAvailable()) {
            await fetch(`${API_URL}/transactions/${id}`, { method: 'DELETE' });
        } else {
            lsK_deleteTransaction(id);
        }
        
        loadTransactions(activeClient.id);
        
        // Refresh balance display
        if (await isBackendAvailable()) {
            const cResp = await fetch(`${API_URL}/clients`);
            clients = await cResp.json();
        } else {
            clients = lsK_getClients();
        }
        
        const updated = clients.find(c => c.id === activeClient.id);
        if (updated) {
            activeClient = updated;
            document.getElementById('activeClientBalance').innerText = `${activeClient.total_balance.toFixed(1)} درهم`;
        }
    } catch (err) {
        console.error("Delete transaction error:", err);
    }
}

async function deleteClient() {
    if (!activeClient) return;
    await deleteClientById(activeClient.id, activeClient.name);
}

async function deleteClientById(id, name) {
    if (!confirm(`هل أنت متأكد من حذف الزبون "${name}" وجميع معاملاته؟`)) return;
    try {
        if (await isBackendAvailable()) {
            await fetch(`${API_URL}/clients/${id}`, { method: 'DELETE' });
        } else {
            lsK_deleteClient(id);
        }
        
        if (activeClient && activeClient.id === id) {
            hideDetail();
        } else {
            loadClients();
            loadSummary();
        }
    } catch (err) {
        console.error("Delete client error:", err);
    }
}

async function clearKonnach() {
    if (!confirm("هل أنت متأكد من مسح جميع بيانات الكوناش (الزبناء والمعاملات)؟ هذه العملية لا يمكن التراجع عنها.")) return;
    try {
        if (await isBackendAvailable()) {
            await fetch(`${API_URL}/clear`, { method: 'DELETE' });
        } else {
            lsK_clearAll();
        }
        loadClients();
        loadSummary();
    } catch (err) {
        console.error("Clear konnach error:", err);
    }
}

// --- Modals ---
function showAddClientModal() {
    document.getElementById('clientModal').style.display = 'flex';
    setTimeout(() => {
        const input = document.getElementById('newName');
        if (input) {
            input.focus();
            input.select();
        }
    }, 150);
}

function showTransactionModal(type) {
    currentTransType = type;
    const title = type === 'took' ? ' أعطيت (كريدي)' : ' (دفع لي) خديت';
    const btn = document.getElementById('btnSaveTrans');

    document.getElementById('transModalTitle').innerText = title;
    btn.innerText = 'حفظ المعاملة';
    btn.style.background = (type === 'took' ? 'var(--gave-text)' : 'var(--took-text)');
    btn.style.color = '#fff';

    document.getElementById('transactionModal').style.display = 'flex';
    setTimeout(() => {
        const input = document.getElementById('transAmount');
        if (input) {
            input.focus();
            input.select();
        }
    }, 150);
}

function closeModals() {
    document.querySelectorAll('.modal').forEach(m => m.style.display = 'none');
}

async function saveClient() {
    const name = document.getElementById('newName').value;
    const phone = document.getElementById('newPhone').value;

    if (!name) return alert('يرجى إدخال الاسم');

    try {
        if (await isBackendAvailable()) {
            await fetch(`${API_URL}/clients`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name, phone })
            });
        } else {
            lsK_createClient({ name, phone });
        }

        closeModals();
        loadClients();
        document.getElementById('newName').value = '';
        document.getElementById('newPhone').value = '';
    } catch (err) {
        console.error("Save client error:", err);
        alert('حدث خطأ أثناء حفظ الزبون');
    }
}

async function saveTransaction() {
    const amountStr = document.getElementById('transAmount').value;
    const amount = parseFloat(amountStr);
    const note = document.getElementById('transNote').value;

    if (isNaN(amount) || amount <= 0) return alert('يرجى إدخال مبلغ صحيح');

    try {
        const payload = {
            client_id: activeClient.id,
            type: currentTransType,
            amount: amount,
            note: note
        };

        if (await isBackendAvailable()) {
            await fetch(`${API_URL}/transactions`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
        } else {
            lsK_createTransaction(payload);
        }

        closeModals();
        document.getElementById('transAmount').value = '';
        document.getElementById('transNote').value = '';

        // Re-fetch client data to get updated balance
        if (await isBackendAvailable()) {
            const cResp = await fetch(`${API_URL}/clients`);
            clients = await cResp.json();
        } else {
            clients = lsK_getClients();
        }
        
        const updated = clients.find(c => c.id === activeClient.id);
        if (updated) {
            activeClient = updated;
            document.getElementById('activeClientBalance').innerText = `${activeClient.total_balance.toFixed(1)} درهم`;
        }

        loadTransactions(activeClient.id);
        loadSummary();
    } catch (err) {
        console.error("Save transaction error:", err);
    }
}

function callClient() {
    if (activeClient && activeClient.phone) {
        window.open(`tel:${activeClient.phone}`);
    } else {
        alert('لا يوجد رقم هاتف لهذا الزبون');
    }
}

// ── PWA & Installation ───────────────────────────────────────────────
let deferredPrompt;
const installBtn = document.getElementById('installBtn');

// Register Service Worker
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js')
            .then(reg => console.log('Konnach SW Registered', reg))
            .catch(err => console.log('Konnach SW Registration Failed', err));
    });
}

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn) installBtn.style.display = 'flex';
});

if (installBtn) {
    installBtn.addEventListener('click', async () => {
        if (!deferredPrompt) {
            alert("التطبيق ليس جاهزاً للتثبيت بعد. يرجى الانتظار بضع ثوانٍ أو تحديث الصفحة.");
            return;
        }
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        console.log(`User response to the install prompt: ${outcome}`);
        deferredPrompt = null;
        installBtn.style.display = 'none';
    });
}

window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    if (installBtn) installBtn.style.display = 'none';
});
