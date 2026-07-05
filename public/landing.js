const API_BASE = 'http://localhost:3000/api';

let tournaments = [];

document.addEventListener('DOMContentLoaded', async () => {
    await loadTournaments();
    setupEventListeners();
});

async function loadTournaments() {
    try {
        const response = await fetch(`${API_BASE}/tournaments`);
        tournaments = await response.json();
        populateTournamentSelect();

        // Auto-select first tournament if available
        if (tournaments.length > 0) {
            document.getElementById('tournamentSelect').value = tournaments[0].id;
            await loadStandingsByRace(tournaments[0].id);
        }
    } catch (error) {
        console.error('Error loading tournaments:', error);
    }
}

function populateTournamentSelect() {
    const select = document.getElementById('tournamentSelect');
    select.innerHTML = '<option value="">Seleccione un campeonato...</option>';

    tournaments.forEach(t => {
        const option = document.createElement('option');
        option.value = t.id;
        option.textContent = t.name;
        select.appendChild(option);
    });
}

function setupEventListeners() {
    document.getElementById('tournamentSelect').addEventListener('change', async (e) => {
        const tournamentId = e.target.value;
        if (tournamentId) {
            await loadStandingsByRace(tournamentId);
        } else {
            showEmptyMessage();
        }
    });
}

async function loadStandingsByRace(tournamentId) {
    try {
        const response = await fetch(`${API_BASE}/standings-by-race/tournament/${tournamentId}`);
        const data = await response.json();
        renderStandingsByRace(data);
    } catch (error) {
        console.error('Error loading standings:', error);
        showEmptyMessage();
    }
}

function renderStandingsByRace(categoriesData) {
    const mainContent = document.getElementById('mainContent');

    if (!categoriesData || categoriesData.length === 0) {
        showEmptyMessage();
        return;
    }

    mainContent.innerHTML = '';

    categoriesData.forEach(category => {
        const categorySection = document.createElement('div');
        categorySection.className = 'category-section';

        const categoryHeader = document.createElement('div');
        categoryHeader.className = 'category-header';
        categoryHeader.innerHTML = `<h2>${category.categoryName}</h2>`;

        const racesGrid = document.createElement('div');
        racesGrid.className = 'races-grid';

        category.races.forEach(race => {
            const raceCard = document.createElement('div');
            raceCard.className = 'race-card';

            const raceHeader = document.createElement('div');
            raceHeader.className = 'race-header';
            raceHeader.innerHTML = `
                <h3>${race.raceName}</h3>
                ${race.raceDate ? `<div class="race-date">${race.raceDate}</div>` : ''}
            `;

            const standingsTable = document.createElement('table');
            standingsTable.className = 'standings-table';
            standingsTable.innerHTML = `
                <thead>
                    <tr>
                        <th class="pos-column">Pos</th>
                        <th>Piloto</th>
                        <th class="points-column">Pts</th>
                    </tr>
                </thead>
                <tbody>
                    ${race.standings.slice(0, 10).map((standing, index) => `
                        <tr>
                            <td class="pos-column">${index + 1}</td>
                            <td>${standing.driverName} <span style="color: #999;">#${standing.driverNumber}</span></td>
                            <td class="points-column">${standing.totalPoints}</td>
                        </tr>
                    `).join('')}
                </tbody>
            `;

            raceCard.appendChild(raceHeader);
            raceCard.appendChild(standingsTable);
            racesGrid.appendChild(raceCard);
        });

        categorySection.appendChild(categoryHeader);
        categorySection.appendChild(racesGrid);
        mainContent.appendChild(categorySection);
    });
}

function showEmptyMessage() {
    const mainContent = document.getElementById('mainContent');
    mainContent.innerHTML = `
        <div class="empty-message">
            <p>Seleccione un campeonato para ver las clasificaciones por fecha</p>
        </div>
    `;
}
