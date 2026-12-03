async function loadStages() {
    const response = await fetch(`${API_BASE}/stages`);
    stages = await response.json();
    const filter = document.getElementById('adminStageTournamentFilter');
    renderStages(filter ? filter.value : '');
}

function renderStages(tournamentFilter = '') {
    const tbody = document.querySelector('#stagesTable tbody');
    tbody.innerHTML = '';

    // Newest Fecha first (by date; undated ones last, then by id)
    const filteredStages = (tournamentFilter
        ? stages.filter(s => s.tournamentId === tournamentFilter)
        : [...stages])
        .sort((a, b) => (b.date || '').localeCompare(a.date || '') || parseInt(b.id) - parseInt(a.id));

    if (filteredStages.length === 0) {
        tbody.innerHTML = '<tr><td colspan="7" style="text-align: center; padding: 40px; color: #999;">No se encontraron fechas</td></tr>';
        return;
    }

    let html = '';
    filteredStages.forEach(stage => {
        const tournamentName = tournaments.find(t => t.id === stage.tournamentId)?.name || '-';
        const stageRaces = races.filter(r => r.stageId === stage.id);
        const raceCount = stageRaces.length;
        const stageRegs = registrations.filter(r => r.stageId === stage.id);
        html += `
            <tr class="stage-row">
                <td>${stage.id}</td>
                <td>${stage.name}</td>
                <td>${stage.date || '-'}</td>
                <td>${stage.location || '-'}</td>
                <td>${tournamentName}</td>
                <td>${raceCount}</td>
                <td>
                    <a class="inscritos-link" href="/inscritos.html?fecha=${stage.id}">Lista de inscritos (${stageRegs.length})</a>
                    <button class="edit" onclick="editStage(${stage.id})">Editar</button>
                    <button class="delete" onclick="deleteStage(${stage.id})">Eliminar</button>
                </td>
            </tr>
            <tr class="stage-races-row">
                <td colspan="7">${renderStageRaces(stageRaces)}</td>
            </tr>
        `;
    });
    tbody.innerHTML = html;
}

// Races that belong to one Fecha, shown underneath it
function renderStageRaces(stageRaces) {
    if (stageRaces.length === 0) {
        return '<div class="stage-races-empty">Sin carreras en esta fecha</div>';
    }
    const rows = stageRaces.map(race => {
        const categoryName = categories.find(c => c.id === race.categoryId)?.name || 'Unknown';
        const raceResults = results.filter(r => r.raceId === race.id);
        const isOpen = expandedRaces.has(race.id);
        return `
            <tr>
                <td>${categoryName}</td>
                <td>
                    <button class="results-toggle" onclick="toggleRaceResults('${race.id}')"
                            aria-expanded="${isOpen}" ${raceResults.length === 0 ? 'disabled' : ''}>
                        <span class="results-toggle-icon">${isOpen ? '▾' : '▸'}</span>
                        ${raceResults.length} resultado${raceResults.length === 1 ? '' : 's'}
                    </button>
                </td>
                <td><a class="inscritos-link" href="/inscritos.html?fecha=${race.stageId}">Resultados</a></td>
            </tr>
            <tr class="race-results-row" id="race-results-${race.id}" ${isOpen ? '' : 'hidden'}>
                <td colspan="3">${renderRaceResults(raceResults)}</td>
            </tr>
        `;
    }).join('');
    return `
        <table class="stage-races">
            <thead>
                <tr>
                    <th>Categoría</th>
                    <th>Resultados</th>
                    <th></th>
                </tr>
            </thead>
            <tbody>${rows}</tbody>
        </table>
    `;
}

// Races whose results are expanded; kept so a reload doesn't collapse them
const expandedRaces = new Set();

function toggleRaceResults(raceId) {
    const row = document.getElementById(`race-results-${raceId}`);
    if (!row) return;
    const open = row.hidden;
    row.hidden = !open;
    if (open) expandedRaces.add(raceId); else expandedRaces.delete(raceId);
    const button = row.previousElementSibling.querySelector('.results-toggle');
    button.setAttribute('aria-expanded', open);
    button.querySelector('.results-toggle-icon').textContent = open ? '▾' : '▸';
}

// One race's results, ordered by finishing position
function renderRaceResults(raceResults) {
    const sorted = [...raceResults].sort((a, b) => (parseInt(a.position) || 999) - (parseInt(b.position) || 999));
    const rows = sorted.map(result => {
        const driver = drivers.find(d => d.id === result.driverId);
        return `
            <tr>
                <td>${result.position}</td>
                <td>${driver ? driver.name : 'Unknown'}${notCountingBadge(result)}</td>
                <td>${result.number || driver?.number ? '#' + (result.number || driver.number) : '-'}</td>
                <td>${result.points}</td>
            </tr>
        `;
    }).join('');
    return `
        <table class="race-results">
            <thead>
                <tr>
                    <th>Pos</th>
                    <th>Piloto</th>
                    <th>Número</th>
                    <th>Puntos</th>
                </tr>
            </thead>
            <tbody>${rows}</tbody>
        </table>
    `;
}

function showStageForm() {
    openForm('stageForm');
    document.getElementById('stageId').value = '';
    document.getElementById('stageName').value = '';
    document.getElementById('stageDate').value = '';
    document.getElementById('stageLocation').value = '';
    document.getElementById('stageTournament').value = document.getElementById('adminStageTournamentFilter').value;
}

function cancelStageForm() {
    document.getElementById('stageForm').style.display = 'none';
}

async function saveStage() {
    const id = document.getElementById('stageId').value;
    const data = {
        name: document.getElementById('stageName').value,
        date: document.getElementById('stageDate').value,
        location: document.getElementById('stageLocation').value,
        tournamentId: document.getElementById('stageTournament').value
    };

    if (!data.name || !data.tournamentId) {
        alert('La fecha necesita un nombre y un campeonato.');
        return;
    }

    const method = id ? 'PUT' : 'POST';
    const url = id ? `${API_BASE}/stages/${id}` : `${API_BASE}/stages`;

    await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    });

    cancelStageForm();
    loadAllData();
}

function editStage(id) {
    const stage = stages.find(s => s.id == id);
    document.getElementById('stageId').value = stage.id;
    document.getElementById('stageName').value = stage.name;
    document.getElementById('stageDate').value = stage.date;
    document.getElementById('stageLocation').value = stage.location;
    document.getElementById('stageTournament').value = stage.tournamentId;
    openForm('stageForm');
}

async function deleteStage(id) {
    if (confirm('¿Está seguro que desea eliminar esta fecha?')) {
        const response = await fetch(`${API_BASE}/stages/${id}`, { method: 'DELETE' });
        if (!response.ok) {
            alert('No se puede eliminar: la fecha todavía tiene carreras. Muévalas o elimínelas primero.');
        }
        loadAllData();
    }
}
