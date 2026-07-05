const API_BASE = 'http://localhost:3000/api';

let categories = [];
let drivers = [];
let races = [];
let results = [];
let tournaments = [];

document.addEventListener('DOMContentLoaded', () => {
    setupTabs();
    loadAllData();
});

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
}

async function loadAllData() {
    await loadCategories();
    await loadTournaments();
    await loadDrivers();
    await loadRaces();
    await loadResults();
    populateSelects();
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
    const response = await fetch(`${API_BASE}/results`);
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

function renderDrivers(categoryFilter = '') {
    const tbody = document.querySelector('#driversTable tbody');
    tbody.innerHTML = '';

    const filteredDrivers = categoryFilter
        ? drivers.filter(d => d.categoryId === categoryFilter)
        : drivers;

    if (filteredDrivers.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 40px; color: #999;">No se encontraron pilotos</td></tr>';
        return;
    }

    filteredDrivers.forEach(driver => {
        const categoryName = categories.find(c => c.id === driver.categoryId)?.name || 'Unknown';
        const row = `
            <tr>
                <td>${driver.id}</td>
                <td>${driver.name}</td>
                <td>${driver.number}</td>
                <td>${categoryName}</td>
                <td>
                    <button class="edit" onclick="editDriver(${driver.id})">Editar</button>
                    <button class="delete" onclick="deleteDriver(${driver.id})">Eliminar</button>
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
        const tournamentName = tournaments.find(t => t.id === race.tournamentId)?.name || '-';
        const row = `
            <tr>
                <td>${race.id}</td>
                <td>${race.name}</td>
                <td>${race.date}</td>
                <td>${race.location}</td>
                <td>${categoryName}</td>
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

function renderResults() {
    const tbody = document.querySelector('#resultsTable tbody');
    tbody.innerHTML = '';

    results.forEach(result => {
        const race = races.find(r => r.id === result.raceId);
        const driver = drivers.find(d => d.id === result.driverId);
        const row = `
            <tr>
                <td>${result.id}</td>
                <td>${race?.name || 'Unknown'}</td>
                <td>${driver?.name || 'Unknown'}</td>
                <td>${result.position}</td>
                <td>${result.points}</td>
                <td>
                    <button class="edit" onclick="editResult(${result.id})">Editar</button>
                    <button class="delete" onclick="deleteResult(${result.id})">Eliminar</button>
                </td>
            </tr>
        `;
        tbody.innerHTML += row;
    });
}

function populateSelects() {
    const driverCategory = document.getElementById('driverCategory');
    const raceCategory = document.getElementById('raceCategory');
    const raceTournament = document.getElementById('raceTournament');
    const resultRace = document.getElementById('resultRace');
    const resultDriver = document.getElementById('resultDriver');
    const adminDriverCategoryFilter = document.getElementById('adminDriverCategoryFilter');

    driverCategory.innerHTML = '<option value="">Seleccionar Categoría</option>';
    raceCategory.innerHTML = '<option value="">Seleccionar Categoría</option>';
    raceTournament.innerHTML = '<option value="">Seleccionar Campeonato (Opcional)</option>';
    resultRace.innerHTML = '<option value="">Seleccionar Carrera</option>';
    resultDriver.innerHTML = '<option value="">Seleccionar Piloto</option>';
    adminDriverCategoryFilter.innerHTML = '<option value="">Todas las Categorías</option>';

    categories.forEach(cat => {
        driverCategory.innerHTML += `<option value="${cat.id}">${cat.name}</option>`;
        raceCategory.innerHTML += `<option value="${cat.id}">${cat.name}</option>`;
        adminDriverCategoryFilter.innerHTML += `<option value="${cat.id}">${cat.name}</option>`;
    });

    tournaments.forEach(tournament => {
        raceTournament.innerHTML += `<option value="${tournament.id}">${tournament.name}</option>`;
    });

    races.forEach(race => {
        resultRace.innerHTML += `<option value="${race.id}">${race.name} (${race.date})</option>`;
    });

    drivers.forEach(driver => {
        resultDriver.innerHTML += `<option value="${driver.id}">${driver.name} (#${driver.number})</option>`;
    });

    adminDriverCategoryFilter.addEventListener('change', (e) => {
        renderDrivers(e.target.value);
    });
}

function showCategoryForm() {
    document.getElementById('categoryForm').style.display = 'block';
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
    document.getElementById('categoryForm').style.display = 'block';
}

async function deleteCategory(id) {
    if (confirm('¿Está seguro que desea eliminar esta categoría?')) {
        await fetch(`${API_BASE}/categories/${id}`, { method: 'DELETE' });
        loadAllData();
    }
}

function showDriverForm() {
    document.getElementById('driverForm').style.display = 'block';
    document.getElementById('driverId').value = '';
    document.getElementById('driverName').value = '';
    document.getElementById('driverNumber').value = '';
    document.getElementById('driverCategory').value = '';
}

function cancelDriverForm() {
    document.getElementById('driverForm').style.display = 'none';
}

async function saveDriver() {
    const id = document.getElementById('driverId').value;
    const data = {
        name: document.getElementById('driverName').value,
        number: document.getElementById('driverNumber').value,
        categoryId: document.getElementById('driverCategory').value
    };

    const method = id ? 'PUT' : 'POST';
    const url = id ? `${API_BASE}/drivers/${id}` : `${API_BASE}/drivers`;

    await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    });

    cancelDriverForm();
    loadAllData();
}

function editDriver(id) {
    const driver = drivers.find(d => d.id == id);
    document.getElementById('driverId').value = driver.id;
    document.getElementById('driverName').value = driver.name;
    document.getElementById('driverNumber').value = driver.number;
    document.getElementById('driverCategory').value = driver.categoryId;
    document.getElementById('driverForm').style.display = 'block';
}

async function deleteDriver(id) {
    if (confirm('¿Está seguro que desea eliminar este piloto?')) {
        await fetch(`${API_BASE}/drivers/${id}`, { method: 'DELETE' });
        loadAllData();
    }
}

function showRaceForm() {
    document.getElementById('raceForm').style.display = 'block';
    document.getElementById('raceId').value = '';
    document.getElementById('raceName').value = '';
    document.getElementById('raceDate').value = '';
    document.getElementById('raceLocation').value = '';
    document.getElementById('raceCategory').value = '';
}

function cancelRaceForm() {
    document.getElementById('raceForm').style.display = 'none';
}

async function saveRace() {
    const id = document.getElementById('raceId').value;
    const data = {
        name: document.getElementById('raceName').value,
        date: document.getElementById('raceDate').value,
        location: document.getElementById('raceLocation').value,
        categoryId: document.getElementById('raceCategory').value,
        tournamentId: document.getElementById('raceTournament').value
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
    document.getElementById('raceName').value = race.name;
    document.getElementById('raceDate').value = race.date;
    document.getElementById('raceLocation').value = race.location;
    document.getElementById('raceCategory').value = race.categoryId;
    document.getElementById('raceTournament').value = race.tournamentId || '';
    document.getElementById('raceForm').style.display = 'block';
}

async function deleteRace(id) {
    if (confirm('¿Está seguro que desea eliminar esta carrera?')) {
        await fetch(`${API_BASE}/races/${id}`, { method: 'DELETE' });
        loadAllData();
    }
}

function showResultForm() {
    document.getElementById('resultForm').style.display = 'block';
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
    document.getElementById('resultForm').style.display = 'block';
}

async function deleteResult(id) {
    if (confirm('¿Está seguro que desea eliminar este resultado?')) {
        await fetch(`${API_BASE}/results/${id}`, { method: 'DELETE' });
        loadAllData();
    }
}
