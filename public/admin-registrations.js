// Inscripciones: pick the Fecha, find a driver by name or RUT and sign them up.
// A driver that doesn't exist yet is created and signed up in one step.

let registrations = [];
let regDriver = null;   // driver picked in the search
let regSearch = null;   // driver-search.js handle

async function loadRegistrations() {
    const response = await fetch(`${API_BASE}/registrations`);
    registrations = await response.json();
}

function activeTournaments() {
    return tournaments.filter(t => t.active === '1');
}

// All tournaments, or only active ones (for signing up)
function tournamentOptionsHTML(placeholder, onlyActive = false) {
    return `<option value="">${placeholder}</option>` +
        (onlyActive ? activeTournaments() : tournaments).map(t => `<option value="${t.id}">${t.name}</option>`).join('');
}

// Fechas, optionally only those of one tournament
function stageOptionsHTML(placeholder, tournamentId = '') {
    const list = sortedStages().filter(s => !tournamentId || s.tournamentId === tournamentId);
    const multipleTournaments = !tournamentId && new Set(stages.map(s => s.tournamentId)).size > 1;
    return `<option value="">${placeholder}</option>` + list.map(stage => {
        const tournamentName = tournaments.find(t => t.id === stage.tournamentId)?.name;
        const label = multipleTournaments && tournamentName ? `${stage.name} — ${tournamentName}` : stage.name;
        return `<option value="${stage.id}">${label}</option>`;
    }).join('');
}

function categoryOptionsHTML(placeholder) {
    return `<option value="">${placeholder}</option>` +
        categories.map(cat => `<option value="${cat.id}">${cat.name}</option>`).join('');
}

// Fechas offered for signing up: those of the chosen tournament (always an active one)
function regStageOptions() {
    const tournamentId = document.getElementById('regTournament').value;
    if (!tournamentId) return '<option value="">Seleccionar Fecha</option>';
    const html = stageOptionsHTML('Seleccionar Fecha', tournamentId);
    return html.split('<option').length > 2 ? html : '<option value="">Este campeonato no tiene fechas</option>';
}

// Fill dropdowns, keeping whatever was selected
function populateRegistrationSelects() {
    const fill = (id, html) => {
        const select = document.getElementById(id);
        const current = select.value;
        select.innerHTML = html;
        select.value = current;
    };
    fill('regTournament', tournamentOptionsHTML('Seleccionar Campeonato', true));
    // Default to the ongoing (active) tournament
    const regTournament = document.getElementById('regTournament');
    if (!regTournament.value && activeTournaments().length) regTournament.value = activeTournaments()[0].id;
    fill('regStage', regStageOptions());
    fill('regCategory', categoryOptionsHTML('Seleccionar Categoría'));
    fill('regNewCategory', categoryOptionsHTML('Seleccionar Categoría'));

    // Picking a tournament narrows the Fecha list to its Fechas
    regTournament.onchange = () => {
        fill('regStage', regStageOptions());
        updateRegButtons();
    };
    updateRegButtons();
}

function showRegMessage(text, isError = false) {
    const box = document.getElementById('regMessage');
    box.textContent = text;
    box.hidden = !text;
    box.classList.toggle('error', isError);
}

function clearRegistrationSearch() {
    regDriver = null;
    regSearch.clear();
    document.getElementById('regDriverCard').hidden = true;
    document.getElementById('regNewDriver').hidden = true;
    document.getElementById('regSearch').focus();
}

function selectedStageLabel() {
    const stage = stages.find(s => s.id === document.getElementById('regStage').value);
    return stage ? stage.name : 'la fecha';
}

function showRegDriver(driver) {
    regDriver = driver;
    document.getElementById('regNewDriver').hidden = true;
    showRegMessage('');
    const card = document.getElementById('regDriverCard');
    const club = [driver.club, driver.domicilio].filter(Boolean).join(' · ');
    card.querySelector('.reg-driver-info').innerHTML = `
        <strong>${driver.name}</strong> · ${driver.rut ? rutFormat(driver.rut) : '<em>sin RUT</em>'}${club ? ' · ' + club : ''}
    `;
    document.getElementById('regCategory').value = driver.categoryId || driver.lastCategoryId || '';
    document.getElementById('regNumber').value = driver.number || '';
    // Drivers without a RUT: offer to add it now (optional)
    const addRut = document.getElementById('regAddRut');
    addRut.hidden = Boolean(driver.rut);
    addRut.value = '';
    addRut.rutRefresh();
    renderRegDriverHistory();
    card.hidden = false;
    updateRegButtons();
}

// "Crear piloto nuevo" from the search: prefill what was typed
function showRegNewDriver({ name, rut }) {
    regDriver = null;
    document.getElementById('regDriverCard').hidden = true;
    showRegMessage('');
    document.getElementById('regNewName').value = name || '';
    document.getElementById('regNewRut').value = rut || '';
    document.getElementById('regNewRut').rutRefresh();
    ['regNewNumber', 'regNewDomicilio', 'regNewClub'].forEach(id => { document.getElementById(id).value = ''; });
    document.getElementById('regNewCategory').value = '';
    document.getElementById('regNewDriver').hidden = false;
    document.getElementById(name ? 'regNewRut' : 'regNewName').focus();
    updateRegButtons();
}

function renderRegDriverHistory() {
    const box = document.querySelector('#regDriverCard .reg-driver-history');
    const mine = registrations.filter(reg => reg.driverId === regDriver.id);
    if (mine.length === 0) {
        box.innerHTML = '<p class="bulk-hint">Este piloto no tiene inscripciones todavía.</p>';
        return;
    }
    const stageOrder = Object.fromEntries(sortedStages().map((st, i) => [st.id, i]));
    mine.sort((a, b) => (stageOrder[a.stageId] ?? 999) - (stageOrder[b.stageId] ?? 999));
    box.innerHTML = '<p class="bulk-hint">Ya inscrito en:</p><ul>' + mine.map(reg => {
        const stage = stages.find(st => st.id === reg.stageId);
        const tournament = tournaments.find(t => t.id === reg.tournamentId);
        const category = categories.find(c => c.id === reg.categoryId);
        const remove = reg.hasResult ? ` <span class="bulk-hint" title="Ya tiene resultado. Para eliminar la inscripción, borre primero el resultado (pestaña Resultados).">P${reg.position} · ${reg.points} pts</span>`
            : ` <button class="delete small" onclick="deleteRegistration(${reg.id})">Eliminar</button>`;
        // Without a result the category can still be changed
        const categoryHtml = reg.hasResult ? (category?.name || '-')
            : `<select class="cat-move" aria-label="Cambiar categoría" onchange="moveRegistration(${reg.id}, this)">${
                categories.map(c => `<option value="${c.id}" ${c.id === reg.categoryId ? 'selected' : ''}>${c.name}</option>`).join('')}</select>`;
        return `<li>${tournament?.name || '-'} · ${stage?.name || '-'} — ${categoryHtml}${reg.number ? ' · #' + reg.number : ''} ${revisionSelect(reg)}${remove}</li>`;
    }).join('') + '</ul>';
}

async function postJson(method, url, body) {
    const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || 'No se pudo guardar');
    return data;
}

// Existing driver: a changed car number (or a RUT added now) updates the
// driver first, so this Fecha and the next ones use it
async function saveRegistration() {
    if (!regDriver) return;
    const stageId = document.getElementById('regStage').value;
    const categoryId = document.getElementById('regCategory').value;
    const number = document.getElementById('regNumber').value.trim();
    const addRut = document.getElementById('regAddRut');
    const newRut = !addRut.hidden && addRut.value.trim() ? addRut.value.trim() : '';
    if (newRut && !rutIsValid(newRut)) {
        showRegMessage('El RUT ingresado no es válido (o déjelo vacío).', true);
        return;
    }
    try {
        if (number !== regDriver.number || newRut) {
            await postJson('PUT', `${API_BASE}/drivers/${regDriver.id}`,
                { name: regDriver.name, number, rut: newRut || regDriver.rut });
        }
        const data = await postJson('POST', `${API_BASE}/registrations`, { driverId: regDriver.id, stageId, categoryId });
        const name = regDriver.name;
        const category = categories.find(c => c.id === categoryId);
        await loadAllData();
        showRegMessage(`${name} inscrito en ${selectedStageLabel()} — ${category?.name}` +
            (number !== regDriver.number ? ` con el número ${number}` : '') +
            `${data.raceCreated ? ' (carrera creada)' : ''}.`);
        clearRegistrationSearch();
    } catch (error) {
        showRegMessage(error.message, true);
    }
}

// New driver: create and sign up in one step
async function createRegistrationDriver() {
    const stageId = document.getElementById('regStage').value;
    const categoryId = document.getElementById('regNewCategory').value;
    try {
        const driver = await postJson('POST', `${API_BASE}/drivers`, {
            rut: document.getElementById('regNewRut').value,
            name: document.getElementById('regNewName').value.trim(),
            number: document.getElementById('regNewNumber').value.trim(),
            categoryId,
            domicilio: document.getElementById('regNewDomicilio').value,
            club: document.getElementById('regNewClub').value
        });
        const category = categories.find(c => c.id === categoryId);
        try {
            await postJson('POST', `${API_BASE}/registrations`, { driverId: driver.id, stageId, categoryId });
        } catch (error) {
            await loadAllData();
            showRegMessage(`Piloto ${driver.name} creado, pero no se pudo inscribir: ${error.message}`, true);
            return;
        }
        await loadAllData();
        showRegMessage(`Piloto ${driver.name} creado e inscrito en ${selectedStageLabel()} — ${category?.name}.`);
        clearRegistrationSearch();
    } catch (error) {
        showRegMessage(error.message, true);
    }
}

async function moveRegistration(id, select) {
    try {
        await postJson('PUT', `${API_BASE}/registrations/${id}/category`, { categoryId: select.value });
        const category = categories.find(c => c.id === select.value);
        await loadAllData();
        showRegMessage(`Inscripción pasada a ${category?.name}.`);
    } catch (error) {
        showRegMessage(error.message, true);
    }
    if (regDriver) renderRegDriverHistory();
}

async function deleteRegistration(id) {
    if (confirm('¿Eliminar esta inscripción?')) {
        const response = await fetch(`${API_BASE}/registrations/${id}`, { method: 'DELETE' });
        if (!response.ok) {
            const body = await response.json().catch(() => ({}));
            alert(body.error || 'No se pudo eliminar la inscripción');
        }
        await loadAllData();
        if (regDriver) renderRegDriverHistory();
    }
}

// Inscribir needs Fecha, Categoría and number; Crear e inscribir also name and a valid RUT
function updateRegButtons() {
    const value = id => document.getElementById(id).value.trim();
    const stageReady = value('regTournament') && value('regStage');
    document.getElementById('regSaveBtn').disabled =
        !regDriver || !stageReady || !value('regCategory') || !value('regNumber');
    document.getElementById('regCreateBtn').disabled =
        !stageReady || !value('regNewName') || !value('regNewNumber') || !value('regNewCategory') || !rutIsValid(value('regNewRut'));
}

document.addEventListener('DOMContentLoaded', () => {
    regSearch = attachDriverSearch(
        document.getElementById('regSearch'),
        document.getElementById('regSearchList'),
        {
            getDrivers: () => drivers,
            getCategories: () => categories,
            onSelect: showRegDriver,
            onCreate: showRegNewDriver
        });
    attachRutInput(document.getElementById('regNewRut'), updateRegButtons);
    // optional: empty is fine, so don't mark it red
    const addRut = document.getElementById('regAddRut');
    attachRutInput(addRut, () => { if (!addRut.value) addRut.classList.remove('rut-invalid'); });
    ['regStage', 'regCategory', 'regNewCategory'].forEach(id =>
        document.getElementById(id).addEventListener('change', updateRegButtons));
    ['regNumber', 'regNewName', 'regNewNumber'].forEach(id =>
        document.getElementById(id).addEventListener('input', updateRegButtons));
});
