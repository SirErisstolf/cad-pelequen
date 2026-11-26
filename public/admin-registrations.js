// Inscripciones: find a driver by RUT and sign them up for a Fecha + category

let registrations = [];
let regDriver = null;   // driver currently found by the RUT search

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
    return html.includes('<option value=""') && html.split('<option').length > 2
        ? html : '<option value="">Este campeonato no tiene fechas</option>';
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
    fill('regTournamentFilter', tournamentOptionsHTML(''));
    fill('regStageFilter', stageOptionsHTML('', document.getElementById('regTournamentFilter').value));
    fill('regCategoryFilter', categoryOptionsHTML(''));

    // Picking a tournament narrows the Fecha list to its Fechas
    document.getElementById('regTournament').onchange = () => {
        fill('regStage', regStageOptions());
        updateRegButtons();
    };
    document.getElementById('regTournamentFilter').onchange = () => {
        fill('regStageFilter', stageOptionsHTML('', document.getElementById('regTournamentFilter').value));
        renderRegistrations();
    };
    document.getElementById('regStageFilter').onchange = renderRegistrations;
    updateRegButtons();
    document.getElementById('regCategoryFilter').onchange = renderRegistrations;
}

function renderRegistrations() {
    const tbody = document.querySelector('#registrationsTable tbody');
    const tournamentFilter = document.getElementById('regTournamentFilter').value;
    const stageFilter = document.getElementById('regStageFilter').value;
    const categoryFilter = document.getElementById('regCategoryFilter').value;
    const stageOrder = Object.fromEntries(sortedStages().map((s, i) => [s.id, i]));

    const rows = registrations
        .filter(reg =>
            (!tournamentFilter || reg.tournamentId === tournamentFilter) &&
            (!stageFilter || reg.stageId === stageFilter) &&
            (!categoryFilter || reg.categoryId === categoryFilter))
        .map(reg => ({
            reg,
            stage: stages.find(s => s.id === reg.stageId),
            tournament: tournaments.find(t => t.id === reg.tournamentId),
            category: categories.find(c => c.id === reg.categoryId),
            driver: drivers.find(d => d.id === reg.driverId)
        }))
        .sort((a, b) =>
            (stageOrder[a.reg.stageId] ?? 999) - (stageOrder[b.reg.stageId] ?? 999) ||
            (a.category?.name || '').localeCompare(b.category?.name || '') ||
            (a.driver?.name || '').localeCompare(b.driver?.name || ''));

    if (rows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; padding: 40px; color: #999;">No hay inscripciones</td></tr>';
        return;
    }

    tbody.innerHTML = rows.map(({ reg, stage, tournament, category, driver }) => `
        <tr>
            <td>${tournament?.name || '-'}</td>
            <td>${stage?.name || '-'}</td>
            <td>${category?.name || '-'}</td>
            <td>${driver?.rut ? rutFormat(driver.rut) : '-'}</td>
            <td>${driver?.name || 'Unknown'}</td>
            <td>${driver ? '#' + driver.number : '-'}</td>
            <td>${reg.hasResult
                ? "<span class=\"bulk-other-cat\" title=\"Elimine primero el resultado\">Con resultado</span>"
                : `<button class="delete" onclick="deleteRegistration(${reg.id})">Eliminar</button>`}</td>
        </tr>
    `).join('');
}

function showRegMessage(text, isError = false) {
    const box = document.getElementById('regMessage');
    box.textContent = text;
    box.hidden = !text;
    box.classList.toggle('error', isError);
}

function clearRegistrationSearch() {
    regDriver = null;
    document.getElementById('regRutSearch').value = '';
    document.getElementById('regRutSearch').rutRefresh();
    document.getElementById('regDriverCard').hidden = true;
    document.getElementById('regNewDriver').hidden = true;
    showRegMessage('');
    document.getElementById('regRutSearch').focus();
}

async function searchRegistrationRut() {
    const value = document.getElementById('regRutSearch').value.trim();
    document.getElementById('regDriverCard').hidden = true;
    document.getElementById('regNewDriver').hidden = true;
    regDriver = null;
    showRegMessage('');
    if (!rutIsValid(value)) {
        showRegMessage('Ingrese un RUT válido.', true);
        return;
    }

    const response = await fetch(`${API_BASE}/drivers/rut/${encodeURIComponent(value)}`);
    const data = await response.json();
    if (response.status === 400) {
        showRegMessage('RUT inválido. Revise el número y el dígito verificador.', true);
        return;
    }
    if (response.status === 404) {
        // Not found: offer to create the driver with this RUT
        const box = document.getElementById('regNewDriver');
        box.querySelector('.reg-new-rut').textContent = rutFormat(data.rut);
        box.dataset.rut = data.rut;
        document.getElementById('regNewName').value = '';
        document.getElementById('regNewNumber').value = '';
        box.hidden = false;
        updateRegButtons();
        return;
    }
    if (!response.ok) {
        showRegMessage(data.error || 'Error al buscar', true);
        return;
    }
    showRegDriver(data);
}

function showRegDriver(driver) {
    regDriver = driver;
    document.getElementById('regRutSearch').value = driver.rut;
    document.getElementById('regRutSearch').rutRefresh();
    const card = document.getElementById('regDriverCard');
    card.querySelector('.reg-driver-info').innerHTML = `
        <strong>${driver.name}</strong> · #${driver.number} · ${rutFormat(driver.rut)}
    `;
    // Only active tournaments can take sign-ups. Default to the table's filters
    // when they point to an active one, otherwise to the ongoing (active) tournament.
    const active = activeTournaments();
    const stageFilter = document.getElementById('regStageFilter').value;
    const fromFilter = document.getElementById('regTournamentFilter').value ||
        stages.find(s => s.id === stageFilter)?.tournamentId || '';
    const tournamentId = active.some(t => t.id === fromFilter) ? fromFilter
        : active.length ? active[0].id : '';
    document.getElementById('regTournament').value = tournamentId;
    document.getElementById('regStage').innerHTML = regStageOptions();
    document.getElementById('regStage').value = stageFilter;
    document.getElementById('regCategory').value = document.getElementById('regCategoryFilter').value || driver.lastCategoryId || '';
    renderRegDriverHistory();
    card.hidden = false;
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
        return `<li>${tournament?.name || '-'} · ${stage?.name || '-'} — ${category?.name || '-'}</li>`;
    }).join('') + '</ul>';
}

async function createRegistrationDriver() {
    const box = document.getElementById('regNewDriver');
    const data = {
        rut: box.dataset.rut,
        name: document.getElementById('regNewName').value.trim(),
        number: document.getElementById('regNewNumber').value.trim()
    };
    if (!data.name || !data.number) {
        showRegMessage('Complete nombre y número.', true);
        return;
    }
    const response = await fetch(`${API_BASE}/drivers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    });
    const driver = await response.json();
    if (!response.ok) {
        showRegMessage(driver.error || 'No se pudo crear el piloto', true);
        return;
    }
    await loadAllData();
    box.hidden = true;
    showRegMessage(`Piloto ${driver.name} creado. Ahora puede inscribirlo.`);
    showRegDriver(driver);
}

async function saveRegistration() {
    if (!regDriver) return;
    const stageId = document.getElementById('regStage').value;
    const categoryId = document.getElementById('regCategory').value;
    if (!document.getElementById('regTournament').value || !stageId || !categoryId) {
        showRegMessage('Seleccione un Campeonato, una Fecha y una Categoría.', true);
        return;
    }
    const response = await fetch(`${API_BASE}/registrations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ driverId: regDriver.id, stageId, categoryId })
    });
    const data = await response.json();
    if (!response.ok) {
        showRegMessage(data.error || 'No se pudo inscribir', true);
        return;
    }
    await loadAllData();
    const stage = stages.find(s => s.id === stageId);
    const category = categories.find(c => c.id === categoryId);
    showRegMessage(`${regDriver.name} inscrito en ${stage?.name} — ${category?.name}${data.raceCreated ? ' (carrera creada)' : ''}.`);
    renderRegDriverHistory();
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

// Inscribir needs Campeonato, Fecha and Categoría; Crear piloto needs name and number
function updateRegButtons() {
    const value = id => document.getElementById(id).value.trim();
    document.getElementById('regSaveBtn').disabled =
        !regDriver || !value('regTournament') || !value('regStage') || !value('regCategory');
    document.getElementById('regCreateBtn').disabled =
        !value('regNewName') || !value('regNewNumber');
}

document.addEventListener('DOMContentLoaded', () => {
    ['regStage', 'regCategory'].forEach(id =>
        document.getElementById(id).addEventListener('change', updateRegButtons));
    ['regNewName', 'regNewNumber'].forEach(id =>
        document.getElementById(id).addEventListener('input', updateRegButtons));
    const input = document.getElementById('regRutSearch');
    // Format the RUT while typing; Buscar stays disabled until it's valid
    attachRutInput(input, valid => {
        document.getElementById('regSearchBtn').disabled = !valid;
        document.getElementById('regRutHint').hidden = valid || input.value === '';
    });
    input.addEventListener('keydown', e => {
        if (e.key === 'Enter' && rutIsValid(input.value)) searchRegistrationRut();
    });
});
