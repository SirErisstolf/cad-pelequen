// Single Fecha page (inscritos.html?fecha=<stageId>): sign drivers up for this
// Fecha, and the list of inscritos grouped by category and sorted by car
// number. Opened from the admin's Fechas tab; printable (the form and the
// buttons are hidden when printing).
const API_BASE = '/api';
const stageId = new URLSearchParams(location.search).get('fecha');

let stage = null;
let tournament = null;
let registrations = [];   // also updated by revision.js
let drivers = [];
let categories = [];
let foundDriver = null;   // driver found by the RUT search
let editingCategory = null;   // category whose results are being entered

function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[ch]);
}

function formatDate(iso) {
    if (!iso) return '';
    const [y, m, d] = iso.split('-');
    return `${d}-${m}-${y}`;
}

// Back to the admin: use the browser history when we came from there, so the
// Fechas tab comes back as it was (filter, scroll); otherwise follow the link.
function goBack() {
    if (document.referrer && new URL(document.referrer).pathname.startsWith('/admin')) {
        history.back();
        return false;
    }
    return true;
}

async function getJson(url) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`${url}: ${response.status}`);
    return response.json();
}

// POST/PUT/DELETE; returns the body, throws with the server's error message
async function send(method, url, body) {
    const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'Error al guardar');
    return data;
}

async function loadData() {
    const [stageData, regs, driverList, categoryList, tournaments] = await Promise.all([
        getJson(`${API_BASE}/stages/${encodeURIComponent(stageId)}`),
        getJson(`${API_BASE}/registrations?stageId=${encodeURIComponent(stageId)}`),
        getJson(`${API_BASE}/drivers`),
        getJson(`${API_BASE}/categories`),
        getJson(`${API_BASE}/tournaments`)
    ]);
    stage = stageData;
    registrations = regs;
    drivers = driverList;
    categories = categoryList;
    tournament = tournaments.find(t => t.id === stage.tournamentId) || null;
}

function renderHeader() {
    const heading = `Inscritos ${stage.name}`;
    document.getElementById('title').textContent = heading;
    document.getElementById('subtitle').textContent =
        [tournament && tournament.name, formatDate(stage.date), stage.location].filter(Boolean).join(' · ');
    document.title = `${heading} - CAD La Isla de Pelequén`;
    document.getElementById('total').textContent =
        `${registrations.length} inscrito${registrations.length === 1 ? '' : 's'}`;
}

function renderList() {
    const list = document.getElementById('list');
    if (registrations.length === 0) {
        list.innerHTML = '<p class="empty">Sin inscritos en esta fecha.</p>';
        return;
    }
    list.innerHTML = categories
        .map(cat => ({ cat, regs: registrations.filter(r => r.categoryId === cat.id) }))
        .filter(group => group.regs.length > 0)
        .map(({ cat, regs }) => {
            const hasResults = regs.some(r => r.hasResult);
            const resultsButton = `<button class="small-btn no-print" onclick="editResults('${cat.id}')">${hasResults ? 'Editar resultados' : 'Cargar resultados'}</button>`;
            if (editingCategory === cat.id) return renderResultsEditor(cat, regs);
            const rows = regs
                .map(reg => {
                    const d = drivers.find(dr => dr.id === reg.driverId) || { name: 'Desconocido', number: '' };
                    // the number used in this Fecha (falls back to the driver's current one)
                    return { reg, d: Object.assign({}, d, { number: reg.number || d.number }) };
                })
                .sort((a, b) => (parseInt(a.d.number) || 9999) - (parseInt(b.d.number) || 9999))
                .map(({ reg, d }) => `
                    <tr>
                        <td>${escapeHtml(d.number) || '-'}</td>
                        <td>${escapeHtml(d.name)}</td>
                        <td>${d.rut ? escapeHtml(rutFormat(d.rut)) : '-'}</td>
                        <td>${escapeHtml(d.club) || '-'}</td>
                        <td>${escapeHtml(d.domicilio) || '-'}</td>
                        <td>${revisionSelect(reg)}</td>
                        <td class="no-print actions">${reg.hasResult
                            ? `<span class="muted" title="Ya tiene resultado. Para eliminar la inscripción, borre primero el resultado (pestaña Resultados).">P${escapeHtml(reg.position)} · ${escapeHtml(reg.points)} pts</span>`
                            : `${categoryMoveSelect(reg)}<button class="link-delete" onclick="removeRegistration('${reg.id}')" title="Eliminar inscripción">✕</button>`}</td>
                    </tr>`).join('');
            return `
                <section>
                    <h2>${escapeHtml(cat.name)} <span>(${regs.length})</span> ${resultsButton}</h2>
                    <table>
                        <thead><tr><th>N°</th><th>Piloto</th><th>RUT</th><th>Club</th><th>Domicilio</th><th>Revisión Técnica</th><th class="no-print"></th></tr></thead>
                        <tbody>${rows}</tbody>
                    </table>
                </section>`;
        }).join('');
}

// ---- Resultados (one category at a time) ----

function driverWithNumber(reg) {
    const d = drivers.find(dr => dr.id === reg.driverId) || { name: 'Desconocido', number: '' };
    return Object.assign({}, d, { number: reg.number || d.number });
}

// Edit mode: position and points per inscrito; only approved ones can get a result
function renderResultsEditor(cat, regs) {
    const rows = regs
        .map(reg => ({ reg, d: driverWithNumber(reg) }))
        .sort((a, b) =>
            (parseInt(a.reg.position) || 999) - (parseInt(b.reg.position) || 999) ||
            (parseInt(a.d.number) || 9999) - (parseInt(b.d.number) || 9999))
        .map(({ reg, d }) => {
            const approved = !reg.revision || reg.revision === 'aprobada';
            const lock = approved ? '' : 'disabled title="Solo inscritos con revisión técnica aprobada"';
            return `
                <tr data-driver-id="${reg.driverId}" data-name="${escapeHtml(d.name)}">
                    <td>${escapeHtml(d.number) || '-'}</td>
                    <td>${escapeHtml(d.name)}${approved ? '' : ' <span class="muted">(no aprobado)</span>'}</td>
                    <td>${revisionSelect(reg)}</td>
                    <td><input type="number" min="1" step="1" class="res-pos" value="${escapeHtml(reg.position)}" ${lock} aria-label="Posición"></td>
                    <td><input type="number" min="0" step="1" class="res-pts" value="${escapeHtml(reg.points)}" ${lock} aria-label="Puntos"></td>
                </tr>`;
        }).join('');
    return `
        <section class="results-editor">
            <h2>${escapeHtml(cat.name)} <span>— resultados</span></h2>
            <p class="muted">Ingrese los puntos y use «Ordenar por puntos» para calcular las posiciones (empates comparten posición), o escriba las posiciones a mano. Deje ambos vacíos para un piloto sin resultado.</p>
            <table>
                <thead><tr><th>N°</th><th>Piloto</th><th>Revisión Técnica</th><th>Posición</th><th>Puntos</th></tr></thead>
                <tbody>${rows}</tbody>
            </table>
            <div class="editor-actions">
                <button class="secondary" onclick="positionsFromPoints()">Ordenar por puntos</button>
                <button onclick="saveResults('${cat.id}')">Guardar resultados</button>
                <button class="secondary" onclick="cancelResults()">Cancelar</button>
            </div>
            <div id="resMessage" class="reg-message error" hidden></div>
        </section>`;
}

// Approving (or un-approving) someone inside the results editor unlocks/locks their row
document.addEventListener('revision-saved', e => {
    const tr = e.target.closest('.results-editor tr');
    if (!tr) return;
    const approved = e.detail === 'aprobada';
    tr.querySelectorAll('.res-pos, .res-pts').forEach(input => {
        input.disabled = !approved;
        if (!approved) input.value = '';
    });
    const tag = tr.querySelector('td:nth-child(2) .muted');
    if (tag) tag.hidden = approved;
    else if (!approved) tr.children[1].insertAdjacentHTML('beforeend', ' <span class="muted">(no aprobado)</span>');
});

function editResults(categoryId) {
    editingCategory = categoryId;
    renderList();
    const first = document.querySelector('.results-editor input:not([disabled])');
    document.querySelector('.results-editor').scrollIntoView({ behavior: 'smooth', block: 'start' });
    if (first) first.focus({ preventScroll: true });
}

function cancelResults() {
    editingCategory = null;
    renderList();
}

// Higher points = better position; ties share it (1, 2, 2, 4)
function positionsFromPoints() {
    const rows = [...document.querySelectorAll('.results-editor tbody tr')]
        .map(tr => ({ pos: tr.querySelector('.res-pos'), pts: tr.querySelector('.res-pts') }))
        .filter(r => !r.pts.disabled && r.pts.value.trim() !== '');
    rows.forEach(r => {
        const points = parseInt(r.pts.value);
        r.pos.value = 1 + rows.filter(o => parseInt(o.pts.value) > points).length;
    });
}

async function saveResults(categoryId) {
    const box = document.getElementById('resMessage');
    const entries = [];
    const errors = [];
    document.querySelectorAll('.results-editor tbody tr').forEach(tr => {
        const pos = tr.querySelector('.res-pos');
        const pts = tr.querySelector('.res-pts');
        if (pos.disabled) return;
        const position = pos.value.trim();
        const points = pts.value.trim();
        if (!position && !points) return;   // no result (an existing one is cleared)
        if (!position || !points) {
            errors.push(`${tr.dataset.name}: falta ${position ? 'puntos' : 'posición'}`);
            return;
        }
        entries.push({ driverId: tr.dataset.driverId, position, points });
    });
    if (errors.length) {
        box.textContent = errors.join(' · ');
        box.hidden = false;
        return;
    }
    try {
        await send('POST', `${API_BASE}/results/bulk`, { stageId, categoryId, entries });
        editingCategory = null;
        await loadData();
        renderHeader();
        renderList();
        const cat = categories.find(c => c.id === categoryId);
        if (document.getElementById('regMessage')) {
            showMessage(`Resultados de ${cat ? cat.name : 'la categoría'} guardados (${entries.length}).`);
        }
    } catch (error) {
        box.textContent = error.message;
        box.hidden = false;
    }
}

// ---- Inscribir piloto (this Fecha only) ----

function categoryOptions(selected) {
    return '<option value="">Seleccionar Categoría</option>' + categories.map(c =>
        `<option value="${c.id}" ${c.id === selected ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('');
}

function showMessage(text, isError) {
    const box = document.getElementById('regMessage');
    box.textContent = text || '';
    box.hidden = !text;
    box.classList.toggle('error', Boolean(isError));
}

let search = null;   // driver-search.js handle

function setupForm() {
    const panel = document.getElementById('regPanel');
    if (!tournament || tournament.active !== '1') {
        panel.innerHTML = '<p class="muted">Este campeonato no está activo: no se aceptan inscripciones en esta fecha.</p>';
        return;
    }
    // suggestions so domicilio and club stay consistent
    ['domicilio', 'club'].forEach(field => {
        const values = [...new Set(drivers.map(d => d[field]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
        document.getElementById(`${field}Options`).innerHTML = values.map(v => `<option value="${escapeHtml(v)}">`).join('');
    });
    search = attachDriverSearch(document.getElementById('regSearch'), document.getElementById('regSearchList'), {
        getDrivers: () => drivers,
        getCategories: () => categories,
        onSelect: showFound,
        onCreate: showNew
    });
    attachRutInput(document.getElementById('newRut'), updateButtons);
    // optional: empty is fine, so don't mark it red
    const addRut = document.getElementById('regAddRut');
    attachRutInput(addRut, () => { if (!addRut.value) addRut.classList.remove('rut-invalid'); });
    ['regNumber', 'newName', 'newNumber'].forEach(id =>
        document.getElementById(id).addEventListener('input', updateButtons));
    ['regCategory', 'newCategory'].forEach(id =>
        document.getElementById(id).addEventListener('change', updateButtons));
}

function updateButtons() {
    const value = id => document.getElementById(id).value.trim();
    document.getElementById('regSaveBtn').disabled = !foundDriver || !value('regCategory') || !value('regNumber');
    document.getElementById('newSaveBtn').disabled =
        !value('newName') || !value('newNumber') || !value('newCategory') || !rutIsValid(value('newRut'));
}

function resetForm() {
    foundDriver = null;
    document.getElementById('regFound').hidden = true;
    document.getElementById('regNew').hidden = true;
    search.clear();
    document.getElementById('regSearch').focus();
}

function showFound(driver) {
    document.getElementById('regNew').hidden = true;
    foundDriver = null;
    showMessage('');
    const already = registrations.find(r => r.driverId === driver.id);
    if (already) {
        const cat = categories.find(c => c.id === already.categoryId);
        showMessage(`${driver.name} ya está inscrito en esta fecha${cat ? ` (${cat.name})` : ''}.`, true);
        document.getElementById('regFound').hidden = true;
        return;
    }
    foundDriver = driver;
    const box = document.getElementById('regFound');
    box.querySelector('.reg-driver-info').innerHTML =
        `<strong>${escapeHtml(driver.name)}</strong> · ${driver.rut ? escapeHtml(rutFormat(driver.rut)) : '<em>sin RUT</em>'}` +
        [driver.club, driver.domicilio].filter(Boolean).map(v => ` · ${escapeHtml(v)}`).join('');
    document.getElementById('regCategory').innerHTML = categoryOptions(driver.categoryId || driver.lastCategoryId || '');
    document.getElementById('regNumber').value = driver.number || '';
    // Drivers without a RUT: offer to add it now (optional)
    const addRut = document.getElementById('regAddRut');
    addRut.hidden = Boolean(driver.rut);
    addRut.value = '';
    addRut.rutRefresh();
    box.hidden = false;
    updateButtons();
}

// "Crear piloto nuevo" from the search: prefill what was typed
function showNew({ name, rut }) {
    foundDriver = null;
    document.getElementById('regFound').hidden = true;
    showMessage('');
    document.getElementById('newName').value = name || '';
    document.getElementById('newRut').value = rut || '';
    document.getElementById('newRut').rutRefresh();
    ['newNumber', 'newDomicilio', 'newClub'].forEach(id => { document.getElementById(id).value = ''; });
    document.getElementById('newCategory').innerHTML = categoryOptions('');
    document.getElementById('regNew').hidden = false;
    document.getElementById(name ? 'newRut' : 'newName').focus();
    updateButtons();
}

async function register(driverId, categoryId) {
    const data = await send('POST', `${API_BASE}/registrations`, { driverId, stageId, categoryId });
    await loadData();
    renderHeader();
    renderList();
    return data;
}

// Found driver: register them; a changed car number updates the driver first,
// so this Fecha (and the next ones) use the new number
async function saveFound() {
    const categoryId = document.getElementById('regCategory').value;
    const number = document.getElementById('regNumber').value.trim();
    const addRut = document.getElementById('regAddRut');
    const newRut = !addRut.hidden && addRut.value.trim() ? addRut.value.trim() : '';
    if (newRut && !rutIsValid(newRut)) {
        showMessage('El RUT ingresado no es válido (o déjelo vacío).', true);
        return;
    }
    try {
        if (number !== foundDriver.number || newRut) {
            await send('PUT', `${API_BASE}/drivers/${foundDriver.id}`,
                { name: foundDriver.name, number, rut: newRut || foundDriver.rut });
        }
        await register(foundDriver.id, categoryId);
        const cat = categories.find(c => c.id === categoryId);
        showMessage(`${foundDriver.name} inscrito en ${cat ? cat.name : 'la categoría'}` +
            (number !== foundDriver.number ? ` con el número ${number}` : '') + '.');
        resetForm();
    } catch (error) {
        showMessage(error.message, true);
    }
}

// New driver: create and register in one step
async function saveNew() {
    const categoryId = document.getElementById('newCategory').value;
    try {
        const driver = await send('POST', `${API_BASE}/drivers`, {
            rut: document.getElementById('newRut').value,
            name: document.getElementById('newName').value.trim(),
            number: document.getElementById('newNumber').value.trim(),
            categoryId,
            domicilio: document.getElementById('newDomicilio').value,
            club: document.getElementById('newClub').value
        });
        await register(driver.id, categoryId);
        const cat = categories.find(c => c.id === categoryId);
        showMessage(`Piloto ${driver.name} creado e inscrito en ${cat ? cat.name : 'la categoría'}.`);
        resetForm();
    } catch (error) {
        showMessage(error.message, true);
    }
}

// Dropdown to move a registration (without result) to another category
function categoryMoveSelect(reg) {
    const options = categories.map(c =>
        `<option value="${c.id}" ${c.id === reg.categoryId ? 'selected' : ''}>${escapeHtml(c.name)}</option>`).join('');
    return `<select class="cat-move" aria-label="Cambiar categoría" title="Cambiar categoría"
                    onchange="moveRegistration('${reg.id}', this)">${options}</select>`;
}

async function moveRegistration(id, select) {
    const reg = registrations.find(r => r.id === id);
    const driver = reg && drivers.find(d => d.id === reg.driverId);
    const category = categories.find(c => c.id === select.value);
    try {
        await send('PUT', `${API_BASE}/registrations/${id}/category`, { categoryId: select.value });
        await loadData();
        renderHeader();
        renderList();
        if (document.getElementById('regMessage')) {
            showMessage(`${driver ? driver.name : 'Piloto'} pasado a ${category ? category.name : 'la categoría'}.`);
        }
    } catch (error) {
        select.value = reg ? reg.categoryId : select.value;
        alert(error.message);
    }
}

async function removeRegistration(id) {
    const reg = registrations.find(r => r.id === id);
    const driver = reg && drivers.find(d => d.id === reg.driverId);
    if (!confirm(`¿Eliminar la inscripción de ${driver ? driver.name : 'este piloto'}?`)) return;
    try {
        await send('DELETE', `${API_BASE}/registrations/${id}`);
        await loadData();
        renderHeader();
        renderList();
    } catch (error) {
        alert(error.message);
    }
}

async function init() {
    if (!stageId) {
        document.getElementById('list').innerHTML = '<p class="error">Falta la Fecha en la dirección.</p>';
        return;
    }
    try {
        await loadData();
    } catch (error) {
        document.getElementById('list').innerHTML = '<p class="error">No se pudo cargar la lista de inscritos.</p>';
        console.error(error);
        return;
    }
    renderHeader();
    renderList();
    setupForm();
}

init();
