const API_BASE = '/api';

// Results only count with an approved revisión técnica (no value = old row, counts)
function resultCounts(result) {
    return !result.revision || result.revision === 'aprobada';
}

function notCountingBadge(result) {
    if (resultCounts(result)) return '';
    const label = result.revision === 'rechazada' ? 'Rechazada' : 'Pendiente';
    return ` <span class="not-counting" title="No suma puntos: revisión técnica ${label.toLowerCase()}">No cuenta · ${label}</span>`;
}

// Deletes after confirming; when the server refuses (e.g. the record still has
// registrations or races), shows its reason. Reloads the data either way.
async function confirmDelete(question, url) {
    if (!confirm(question)) return;
    const response = await fetch(url, { method: 'DELETE' });
    if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        alert(body.error || 'No se pudo eliminar');
    }
    loadAllData();
}

// Shows a form and scrolls it into view. Forms sit above long tables, so
// without the scroll an Editar far down the page looks like it did nothing.
function openForm(id) {
    const form = document.getElementById(id);
    form.style.display = 'block';
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const first = form.querySelector('input:not([type=hidden]), select');
    if (first) first.focus({ preventScroll: true });
}

// Names of the categories a driver races in (from their races), or '-'
function driverCategoryNames(driver) {
    const names = (driver.categoryIds || []).map(id => categories.find(c => c.id === id)?.name).filter(Boolean);
    return names.length ? names.join(', ') : '-';
}

// "Fecha 1 - Moto Promocional": the race's Fecha (stage) plus its name
function raceLabel(race) {
    if (!race) return 'Unknown';
    return race.stageName ? `${race.stageName} - ${race.name}` : race.name;
}

let categories = [];
let drivers = [];
let races = [];
let results = [];
let tournaments = [];
let stages = [];

document.addEventListener('DOMContentLoaded', () => {
    setupTabs();
    // Pilotos form: format the RUT while typing; Guardar stays disabled until it's valid
    attachRutInput(document.getElementById('driverRut'), valid => {
        const input = document.getElementById('driverRut');
        // a stored "por verificar" RUT left as is can still be saved
        const unchanged = Boolean(input.dataset.original) && rutClean(input.value) === rutClean(input.dataset.original);
        document.getElementById('driverSaveBtn').disabled = !valid && !unchanged;
        document.getElementById('driverRutHint').hidden = valid || input.value === '';
    });
    // Keep the address in sync with the filters, and react to back/forward
    Object.values(URL_FILTERS).forEach(id => {
        document.getElementById(id).addEventListener('change', () => saveStateToUrl());
    });
    window.addEventListener('popstate', applyStateFromUrl);
    applyTabFromUrl();
    loadAllData().then(applyStateFromUrl);
});

// The current tab and filters live in the address (e.g.
// /admin#tab=results&resultStage=2), so a refresh opens the same view.
const URL_FILTERS = {
    tournament: 'adminStageTournamentFilter',
    driverCategory: 'adminDriverCategoryFilter',
    resultStage: 'adminResultStageFilter',
    resultCategory: 'adminResultCategoryFilter'
};
let applyingUrlState = false;

function currentTab() {
    return document.querySelector('.tab-btn.active')?.getAttribute('data-tab') || 'tournaments';
}

function saveStateToUrl({ newEntry = false } = {}) {
    if (applyingUrlState) return;
    const params = new URLSearchParams();
    params.set('tab', currentTab());
    for (const [key, id] of Object.entries(URL_FILTERS)) {
        const value = document.getElementById(id).value;
        if (value) params.set(key, value);
        // Fechas defaults to the active championship, so "Todos" must be kept explicitly
        else if (key === 'tournament') params.set(key, 'all');
    }
    const hash = '#' + params.toString();
    if (location.hash === hash) return;
    if (newEntry) history.pushState(null, '', hash);
    else history.replaceState(null, '', hash);
}

function urlParams() {
    return new URLSearchParams(location.hash.slice(1));
}

function applyTabFromUrl() {
    const tab = urlParams().get('tab');
    if (tab && document.getElementById(tab) && document.querySelector(`[data-tab="${tab}"]`)) {
        applyingUrlState = true;
        switchTab(tab);
        applyingUrlState = false;
    }
}

// Needs the dropdowns filled, so it runs after the data has loaded
function applyStateFromUrl() {
    applyTabFromUrl();
    const params = urlParams();
    applyingUrlState = true;
    for (const [key, id] of Object.entries(URL_FILTERS)) {
        const select = document.getElementById(id);
        let value = params.get(key) || '';
        // Fechas: no choice in the address yet -> the active championship
        if (key === 'tournament') {
            if (!params.has(key)) value = tournaments.find(t => t.active === '1')?.id || '';
            if (value === 'all') value = '';
        }
        // Ignore values that no longer exist (e.g. a deleted Fecha)
        select.value = [...select.options].some(o => o.value === value) ? value : '';
    }
    applyingUrlState = false;
    renderDrivers();
    renderStages(document.getElementById('adminStageTournamentFilter').value);
    renderResults();
    populateRegistrationSelects();
    saveStateToUrl();
}

function setupTabs() {
    const tabButtons = document.querySelectorAll('.tab-btn');
    tabButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            const tabName = btn.getAttribute('data-tab');
            switchTab(tabName);
        });
    });
}

function switchTab(tabName) {
    document.querySelectorAll('.tab-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(content => content.classList.remove('active'));

    document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');
    document.getElementById(tabName).classList.add('active');
    // A new tab is a new history entry, so the browser's back button returns to the previous tab
    saveStateToUrl({ newEntry: true });
}

async function loadAllData() {
    await loadCategories();
    await loadTournaments();
    await loadStages();
    await loadDrivers();
    await loadRaces();
    await loadResults();
    await loadRegistrations();
    renderDrivers();   // again, now that registrations are loaded (hides Eliminar for drivers with registrations)
    populateSelects();
    renderStages(document.getElementById('adminStageTournamentFilter').value);
    populateResultFilters();
    renderResults();
    populateRegistrationSelects();
}

async function loadTournaments() {
    const response = await fetch(`${API_BASE}/tournaments`);
    tournaments = await response.json();
    renderTournaments();
}

async function loadCategories() {
    const response = await fetch(`${API_BASE}/categories`);
    categories = await response.json();
    renderCategories();
}

async function loadDrivers() {
    const response = await fetch(`${API_BASE}/drivers`);
    drivers = await response.json();
    renderDrivers();
}

async function loadRaces() {
    const response = await fetch(`${API_BASE}/races`);
    races = await response.json();
    renderRaces();
}

async function loadResults() {
    // all=1: also the results that don't count (revisión técnica not approved), flagged in the lists
    const response = await fetch(`${API_BASE}/results?all=1`);
    results = await response.json();
    renderResults();
}

function renderCategories() {
    const tbody = document.querySelector('#categoriesTable tbody');
    tbody.innerHTML = '';

    categories.forEach(category => {
        const row = `
            <tr>
                <td>${category.id}</td>
                <td>${category.name}</td>
                <td>${category.description}</td>
                <td>
                    <button class="edit" onclick="editCategory(${category.id})">Editar</button>
                    <button class="delete" onclick="deleteCategory(${category.id})">Eliminar</button>
                </td>
            </tr>
        `;
        tbody.innerHTML += row;
    });
}

function renderDrivers(categoryFilter = document.getElementById('adminDriverCategoryFilter').value) {
    const tbody = document.querySelector('#driversTable tbody');
    tbody.innerHTML = '';

    const filteredDrivers = categoryFilter
        ? drivers.filter(d => d.categoryId === categoryFilter || (d.categoryIds || []).includes(categoryFilter))
        : drivers;

    if (filteredDrivers.length === 0) {
        tbody.innerHTML = '<tr><td colspan="9" style="text-align: center; padding: 40px; color: #999;">No se encontraron pilotos</td></tr>';
        return;
    }

    filteredDrivers.forEach(driver => {
        const mainCategory = categories.find(c => c.id === driver.categoryId)?.name || '-';
        const racedIn = driverCategoryNames(driver);
        const row = `
            <tr>
                <td>${driver.id}</td>
                <td>${driver.rut ? rutLabel(driver.rut) : '-'}</td>
                <td>${driver.name}</td>
                <td>${driver.number}</td>
                <td>${mainCategory}</td>
                <td>${racedIn}</td>
                <td>${driver.domicilio || '-'}</td>
                <td>${driver.club || '-'}</td>
                <td>
                    <button class="edit" onclick="editDriver(${driver.id})">Editar</button>
                    ${registrations.some(r => r.driverId === driver.id) ? '' /* has registrations/results: can't be deleted */
                        : `<button class="delete" onclick="deleteDriver(${driver.id})">Eliminar</button>`}
                </td>
            </tr>
        `;
        tbody.innerHTML += row;
    });
}

function renderTournaments() {
    const tbody = document.querySelector('#tournamentsTable tbody');
    tbody.innerHTML = '';

    tournaments.forEach(tournament => {
        const row = `
            <tr>
                <td>${tournament.id}</td>
                <td>${tournament.name}</td>
                <td>${tournament.description}</td>
                <td>${tournament.startDate}</td>
                <td>${tournament.endDate}</td>
                <td>${tournament.active === '1' ? '✅ Sí' : 'No'}</td>
                <td>
                    <button class="edit" onclick="editTournament(${tournament.id})">Editar</button>
                    <button class="delete" onclick="deleteTournament(${tournament.id})">Eliminar</button>
                </td>
            </tr>
        `;
        tbody.innerHTML += row;
    });
}

function renderRaces() {
    const tbody = document.querySelector('#racesTable tbody');
    tbody.innerHTML = '';

    races.forEach(race => {
        const categoryName = categories.find(c => c.id === race.categoryId)?.name || 'Unknown';
        const stageName = stages.find(s => s.id === race.stageId)?.name || '-';
        const tournamentName = tournaments.find(t => t.id === race.tournamentId)?.name || '-';
        const row = `
            <tr>
                <td>${race.id}</td>
                <td>${categoryName}</td>
                <td>${stageName}</td>
                <td>${tournamentName}</td>
                <td>
                    <button class="edit" onclick="editRace(${race.id})">Editar</button>
                    <button class="delete" onclick="deleteRace(${race.id})">Eliminar</button>
                </td>
            </tr>
        `;
        tbody.innerHTML += row;
    });
}

// Fechas in calendar order: by date, then id (Fechas without a date go last)
function sortedStages() {
    return [...stages].sort((a, b) =>
        (a.date || '9999').localeCompare(b.date || '9999') || parseInt(a.id) - parseInt(b.id));
}

function renderResults() {
    const tbody = document.querySelector('#resultsTable tbody');
    tbody.innerHTML = '';

    const stageFilter = document.getElementById('adminResultStageFilter')?.value || '';
    const categoryFilter = document.getElementById('adminResultCategoryFilter')?.value || '';
    const stageOrder = Object.fromEntries(sortedStages().map((s, i) => [s.id, i]));

    const rows = results
        .map(result => ({ result, race: races.find(r => r.id === result.raceId) }))
        .filter(({ race }) =>
            (!stageFilter || race?.stageId === stageFilter) &&
            (!categoryFilter || race?.categoryId === categoryFilter))
        // Sort by Fecha, then category, then finishing position
        .sort((a, b) =>
            (stageOrder[a.race?.stageId] ?? 999) - (stageOrder[b.race?.stageId] ?? 999) ||
            (a.race?.name || '').localeCompare(b.race?.name || '') ||
            (parseInt(a.result.position) || 999) - (parseInt(b.result.position) || 999));

    if (rows.length === 0) {
        tbody.innerHTML = '<tr><td colspan="6" style="text-align: center; padding: 40px; color: #999;">No se encontraron resultados</td></tr>';
        return;
    }

    let html = '';
    rows.forEach(({ result, race }) => {
        const driver = drivers.find(d => d.id === result.driverId);
        const row = `
            <tr>
                <td>${race?.stageName || '-'}</td>
                <td>${race?.name || 'Unknown'}</td>
                <td>${driver?.name || 'Unknown'}${notCountingBadge(result)}</td>
                <td>${result.position}</td>
                <td>${result.points}</td>
                <td>
                    <button class="edit" onclick="editResult(${result.id})">Editar</button>
                    <button class="delete" onclick="deleteResult(${result.id})">Eliminar</button>
                </td>
            </tr>
        `;
        html += row;
    });
    tbody.innerHTML = html;
}

// Fecha and Categoría filters above the Resultados table
function populateResultFilters() {
    const stageSelect = document.getElementById('adminResultStageFilter');
    const categorySelect = document.getElementById('adminResultCategoryFilter');
    const currentStage = stageSelect.value;
    const currentCategory = categorySelect.value;

    stageSelect.innerHTML = '<option value="">Todas las Fechas</option>';
    const multipleTournaments = new Set(stages.map(s => s.tournamentId)).size > 1;
    sortedStages().forEach(stage => {
        const tournamentName = tournaments.find(t => t.id === stage.tournamentId)?.name;
        const label = multipleTournaments && tournamentName ? `${stage.name} — ${tournamentName}` : stage.name;
        stageSelect.innerHTML += `<option value="${stage.id}">${label}</option>`;
    });

    categorySelect.innerHTML = '<option value="">Todas las Categorías</option>';
    categories.forEach(cat => {
        categorySelect.innerHTML += `<option value="${cat.id}">${cat.name}</option>`;
    });

    stageSelect.value = currentStage;
    categorySelect.value = currentCategory;
    stageSelect.onchange = renderResults;
    categorySelect.onchange = renderResults;
}

function populateSelects() {
    const raceCategory = document.getElementById('raceCategory');
    const raceStage = document.getElementById('raceStage');
    const stageTournament = document.getElementById('stageTournament');
    const adminStageTournamentFilter = document.getElementById('adminStageTournamentFilter');
    const resultRace = document.getElementById('resultRace');
    const resultDriver = document.getElementById('resultDriver');
    const adminDriverCategoryFilter = document.getElementById('adminDriverCategoryFilter');
    const driverCategory = document.getElementById('driverCategory');

    raceCategory.innerHTML = '<option value="">Seleccionar Categoría</option>';
    raceStage.innerHTML = '<option value="">Seleccionar Fecha</option>';
    stageTournament.innerHTML = '<option value="">Seleccionar Campeonato</option>';
    const currentStageFilter = adminStageTournamentFilter.value;
    adminStageTournamentFilter.innerHTML = '<option value="">Todos los Campeonatos</option>';
    resultRace.innerHTML = '<option value="">Seleccionar Carrera</option>';
    resultDriver.innerHTML = '<option value="">Seleccionar Piloto</option>';
    adminDriverCategoryFilter.innerHTML = '<option value="">Todas las Categorías</option>';
    driverCategory.innerHTML = '<option value="">Seleccionar Categoría</option>';
    // Suggest the values already in use so domicilio and club stay consistent
    ['domicilio', 'club'].forEach(field => {
        const values = [...new Set(drivers.map(d => d[field]).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'es'));
        document.getElementById(`${field}Options`).innerHTML = values.map(v => `<option value="${v}">`).join('');
    });

    categories.forEach(cat => {
        raceCategory.innerHTML += `<option value="${cat.id}">${cat.name}</option>`;
        adminDriverCategoryFilter.innerHTML += `<option value="${cat.id}">${cat.name}</option>`;
        driverCategory.innerHTML += `<option value="${cat.id}">${cat.name}</option>`;
    });

    tournaments.forEach(tournament => {
        stageTournament.innerHTML += `<option value="${tournament.id}">${tournament.name}</option>`;
        adminStageTournamentFilter.innerHTML += `<option value="${tournament.id}">${tournament.name}</option>`;
    });
    adminStageTournamentFilter.value = currentStageFilter;
    adminStageTournamentFilter.onchange = (e) => renderStages(e.target.value);

    stages.forEach(stage => {
        const tournamentName = tournaments.find(t => t.id === stage.tournamentId)?.name || '-';
        raceStage.innerHTML += `<option value="${stage.id}">${stage.name} — ${tournamentName}</option>`;
    });

    races.forEach(race => {
        resultRace.innerHTML += `<option value="${race.id}">${raceLabel(race)}${race.date ? ` (${race.date})` : ''}</option>`;
    });

    drivers.forEach(driver => {
        resultDriver.innerHTML += `<option value="${driver.id}">${driver.name} (#${driver.number})</option>`;
    });

    adminDriverCategoryFilter.addEventListener('change', (e) => {
        renderDrivers(e.target.value);
    });
}

function showCategoryForm() {
    openForm('categoryForm');
    document.getElementById('categoryId').value = '';
    document.getElementById('categoryName').value = '';
    document.getElementById('categoryDescription').value = '';
}

function cancelCategoryForm() {
    document.getElementById('categoryForm').style.display = 'none';
}

async function saveCategory() {
    const id = document.getElementById('categoryId').value;
    const data = {
        name: document.getElementById('categoryName').value,
        description: document.getElementById('categoryDescription').value
    };

    const method = id ? 'PUT' : 'POST';
    const url = id ? `${API_BASE}/categories/${id}` : `${API_BASE}/categories`;

    await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    });

    cancelCategoryForm();
    loadAllData();
}

function editCategory(id) {
    const category = categories.find(c => c.id == id);
    document.getElementById('categoryId').value = category.id;
    document.getElementById('categoryName').value = category.name;
    document.getElementById('categoryDescription').value = category.description;
    openForm('categoryForm');
}

async function deleteCategory(id) {
    await confirmDelete('¿Está seguro que desea eliminar esta categoría?', `${API_BASE}/categories/${id}`);
}

function showDriverForm() {
    openForm('driverForm');
    document.getElementById('driverId').value = '';
    document.getElementById('driverRut').value = '';
    document.getElementById('driverRut').dataset.original = '';
    document.getElementById('driverRut').rutRefresh();
    document.getElementById('driverName').value = '';
    document.getElementById('driverNumber').value = '';
    document.getElementById('driverCategory').value = '';
    document.getElementById('driverDomicilio').value = '';
    document.getElementById('driverClub').value = '';
}

function cancelDriverForm() {
    document.getElementById('driverForm').style.display = 'none';
}

async function saveDriver() {
    const id = document.getElementById('driverId').value;
    const rutInput = document.getElementById('driverRut');
    const rutUnchanged = Boolean(rutInput.dataset.original) && rutClean(rutInput.value) === rutClean(rutInput.dataset.original);
    if (!rutIsValid(rutInput.value) && !rutUnchanged) return;
    const data = {
        rut: document.getElementById('driverRut').value,
        name: document.getElementById('driverName').value,
        number: document.getElementById('driverNumber').value,
        categoryId: document.getElementById('driverCategory').value,
        domicilio: document.getElementById('driverDomicilio').value,
        club: document.getElementById('driverClub').value
    };

    const method = id ? 'PUT' : 'POST';
    const url = id ? `${API_BASE}/drivers/${id}` : `${API_BASE}/drivers`;

    const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    });
    if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        alert(body.error || 'No se pudo guardar el piloto');
        return;
    }

    cancelDriverForm();
    loadAllData();
}

function editDriver(id) {
    const driver = drivers.find(d => d.id == id);
    document.getElementById('driverId').value = driver.id;
    document.getElementById('driverRut').value = driver.rut || '';
    document.getElementById('driverRut').dataset.original = driver.rut || '';
    document.getElementById('driverRut').rutRefresh();
    document.getElementById('driverName').value = driver.name;
    document.getElementById('driverNumber').value = driver.number;
    document.getElementById('driverCategory').value = driver.categoryId || '';
    document.getElementById('driverDomicilio').value = driver.domicilio || '';
    document.getElementById('driverClub').value = driver.club || '';
    openForm('driverForm');
}

async function deleteDriver(id) {
    await confirmDelete('¿Está seguro que desea eliminar este piloto?', `${API_BASE}/drivers/${id}`);
}

function showRaceForm() {
    openForm('raceForm');
    document.getElementById('raceId').value = '';
    document.getElementById('raceCategory').value = '';
    document.getElementById('raceStage').value = '';
}

function cancelRaceForm() {
    document.getElementById('raceForm').style.display = 'none';
}

async function saveRace() {
    const id = document.getElementById('raceId').value;
    const data = {
        categoryId: document.getElementById('raceCategory').value,
        stageId: document.getElementById('raceStage').value
    };

    const method = id ? 'PUT' : 'POST';
    const url = id ? `${API_BASE}/races/${id}` : `${API_BASE}/races`;

    await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    });

    cancelRaceForm();
    loadAllData();
}

function editRace(id) {
    const race = races.find(r => r.id == id);
    document.getElementById('raceId').value = race.id;
    document.getElementById('raceCategory').value = race.categoryId;
    document.getElementById('raceStage').value = race.stageId || '';
    openForm('raceForm');
}

async function deleteRace(id) {
    await confirmDelete('¿Está seguro que desea eliminar esta carrera?', `${API_BASE}/races/${id}`);
}

function showResultForm() {
    document.getElementById("bulkResultForm").style.display = "none";
    openForm('resultForm');
    document.getElementById('resultId').value = '';
    document.getElementById('resultRace').value = '';
    document.getElementById('resultDriver').value = '';
    document.getElementById('resultPosition').value = '';
    document.getElementById('resultPoints').value = '';
}

function cancelResultForm() {
    document.getElementById('resultForm').style.display = 'none';
}

async function saveResult() {
    const id = document.getElementById('resultId').value;
    const data = {
        raceId: document.getElementById('resultRace').value,
        driverId: document.getElementById('resultDriver').value,
        position: document.getElementById('resultPosition').value,
        points: document.getElementById('resultPoints').value
    };

    const method = id ? 'PUT' : 'POST';
    const url = id ? `${API_BASE}/results/${id}` : `${API_BASE}/results`;

    await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    });

    cancelResultForm();
    loadAllData();
}

function editResult(id) {
    const result = results.find(r => r.id == id);
    document.getElementById('resultId').value = result.id;
    document.getElementById('resultRace').value = result.raceId;
    document.getElementById('resultDriver').value = result.driverId;
    document.getElementById('resultPosition').value = result.position;
    document.getElementById('resultPoints').value = result.points;
    openForm('resultForm');
}

async function deleteResult(id) {
    await confirmDelete('¿Eliminar este resultado? El piloto seguirá inscrito en la carrera.', `${API_BASE}/results/${id}`);
}
