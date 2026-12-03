const API_BASE = '/api';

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

document.addEventListener('DOMContentLoaded', () => {
    setupTabs();
    loadAllData();
    loadYouTubeGallery();
    loadCalendar();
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

    const tabBtn = document.querySelector(`[data-tab="${tabName}"]`);
    if (tabBtn) {
        tabBtn.classList.add('active');
    }
    document.getElementById(tabName).classList.add('active');
}

// Make switchTab available globally
window.switchTab = switchTab;

async function loadAllData() {
    await loadCategories();
    await loadTournaments();
    await loadDrivers();
    await loadRaces();
    await loadResults();
    populateFilters();
    showEmptyStandings();
    setupDashboard();
}

async function setupDashboard() {
    const dashboardTournamentFilter = document.getElementById('dashboardTournamentFilter');
    dashboardTournamentFilter.innerHTML = '<option value="">Seleccione un campeonato...</option>';

    tournaments.forEach(t => {
        dashboardTournamentFilter.innerHTML += `<option value="${t.id}">${t.name}</option>`;
    });

    // Default: the active championship (the one open for sign-ups in the admin);
    // if none is active, the one that started most recently
    const defaultTournament = tournaments.find(t => t.active === '1')
        || [...tournaments].sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''))[0];
    if (defaultTournament) {
        dashboardTournamentFilter.value = defaultTournament.id;
        await loadDashboardStandings(defaultTournament.id);
    }

    dashboardTournamentFilter.addEventListener('change', async (e) => {
        if (e.target.value) {
            await loadDashboardStandings(e.target.value);
        } else {
            document.getElementById('dashboardContent').innerHTML = '';
        }
    });
}

async function loadDashboardStandings(tournamentId) {
    try {
        const response = await fetch(`${API_BASE}/detailed-standings/tournament/${tournamentId}`);
        const data = await response.json();
        renderDashboardStandings(data);
    } catch (error) {
        console.error('Error loading dashboard standings:', error);
    }
}

function renderDashboardStandings(categoriesData) {
    const container = document.getElementById('dashboardContent');
    container.innerHTML = '';

    if (!categoriesData || categoriesData.length === 0) {
        container.innerHTML = '<p style="text-align: center; color: #999; padding: 40px;">No hay datos disponibles</p>';
        return;
    }

    categoriesData.forEach(category => {
        const categorySection = document.createElement('div');
        categorySection.className = 'category-standings-section';

        const categoryHeader = document.createElement('h3');
        categoryHeader.className = 'category-standings-header';
        categoryHeader.textContent = category.categoryName;

        const tableWrapper = document.createElement('div');
        tableWrapper.className = 'table-wrapper';

        const table = document.createElement('table');
        table.className = 'standings-detail-table';

        // Build table header
        let headerHTML = `
            <thead>
                <tr>
                    <th>Pos</th>
                    <th>Piloto</th>
                    <th>Número</th>
        `;

        category.races.forEach(race => {
            // Column header is the stage name, e.g. "Fecha 1"
            const shortName = race.stageName || race.raceName;
            headerHTML += `<th class="race-header">${shortName}</th>`;
        });

        headerHTML += `
                    <th class="total-header">Total</th>
                </tr>
            </thead>
        `;

        // Build table body
        let bodyHTML = '<tbody>';
        category.drivers.forEach((driver, index) => {
            bodyHTML += `
                <tr>
                    <td class="pos-column"><strong>${index + 1}</strong></td>
                    <td>${driver.driverName}</td>
                    <td class="number-column">${driver.driverNumber}</td>
            `;

            category.races.forEach(race => {
                const points = driver.racePoints[race.raceId] || '-';
                bodyHTML += `<td class="points-cell">${points}</td>`;
            });

            bodyHTML += `
                    <td class="total-column"><strong>${driver.totalPoints}</strong></td>
                </tr>
            `;
        });
        bodyHTML += '</tbody>';

        table.innerHTML = headerHTML + bodyHTML;
        tableWrapper.appendChild(table);
        categorySection.appendChild(categoryHeader);
        categorySection.appendChild(tableWrapper);
        container.appendChild(categorySection);
    });
}

function showEmptyStandings() {
    const tbody = document.querySelector('#standingsTable tbody');
    tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 40px; color: #999;">Seleccione un campeonato y una categoría para ver la clasificación</td></tr>';
}

async function loadTournaments() {
    const response = await fetch(`${API_BASE}/tournaments`);
    tournaments = await response.json();
    renderTournaments();
}

async function loadCategories() {
    const response = await fetch(`${API_BASE}/categories`);
    categories = await response.json();
}

async function loadDrivers() {
    const response = await fetch(`${API_BASE}/drivers`);
    drivers = await response.json();
    renderDrivers();
}

async function loadRaces() {
    const response = await fetch(`${API_BASE}/races`);
    races = await response.json();
    showEmptyRaces();
}

function showEmptyRaces() {
    const tbody = document.querySelector('#racesTable tbody');
    tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 40px; color: #999;">Seleccione un campeonato para ver las carreras</td></tr>';
}

async function loadResults() {
    const response = await fetch(`${API_BASE}/results`);
    results = await response.json();
    showEmptyResults();
}

function showEmptyResults() {
    const tbody = document.querySelector('#resultsTable tbody');
    tbody.innerHTML = '<tr><td colspan="4" style="text-align: center; padding: 40px; color: #999;">Seleccione una carrera para ver los resultados</td></tr>';
}

async function loadStandings(categoryId = '', tournamentId = '') {
    let url;
    if (tournamentId && categoryId) {
        url = `${API_BASE}/tournaments/${tournamentId}/standings?categoryId=${categoryId}`;
    } else if (tournamentId) {
        url = `${API_BASE}/tournaments/${tournamentId}/standings`;
    } else if (categoryId) {
        url = `${API_BASE}/standings/${categoryId}`;
    } else {
        url = `${API_BASE}/standings`;
    }
    const response = await fetch(url);
    const standings = await response.json();
    renderStandings(standings);
}

function renderStandings(standings) {
    const tbody = document.querySelector('#standingsTable tbody');
    tbody.innerHTML = '';

    if (standings.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 40px; color: #999;">No se encontraron resultados</td></tr>';
        return;
    }

    standings.forEach((standing, index) => {
        const row = `
            <tr>
                <td><strong>${index + 1}</strong></td>
                <td>${standing.driverName}</td>
                <td>${standing.driverNumber}</td>
                <td><strong>${standing.totalPoints}</strong></td>
                <td>${standing.racesCount}</td>
            </tr>
        `;
        tbody.innerHTML += row;
    });
}

function renderDrivers(categoryFilter = '') {
    const tbody = document.querySelector('#driversTable tbody');
    tbody.innerHTML = '';

    const filteredDrivers = categoryFilter
        ? drivers.filter(d => d.categoryId === categoryFilter || (d.categoryIds || []).includes(categoryFilter))
        : drivers;

    if (filteredDrivers.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align: center; padding: 40px; color: #999;">No se encontraron pilotos</td></tr>';
        return;
    }

    filteredDrivers.forEach(driver => {
        // main category; falls back to the categories raced in
        const categoryName = categories.find(c => c.id === driver.categoryId)?.name
            || (driver.categoryIds || []).map(id => categories.find(c => c.id === id)?.name).filter(Boolean).join(', ') || '-';
        const row = `
            <tr>
                <td>${driver.id}</td>
                <td>${driver.name}</td>
                <td>${driver.number}</td>
                <td>${categoryName}</td>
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
                <td><strong>${tournament.name}</strong></td>
                <td>${tournament.description}</td>
                <td>${tournament.startDate}</td>
                <td>${tournament.endDate}</td>
                <td>
                    <button class="btn-view" onclick="viewTournamentStandings('${tournament.id}', '${tournament.name}')">Ver Clasificación</button>
                </td>
            </tr>
        `;
        tbody.innerHTML += row;
    });
}

function renderRaces(tournamentFilter = '') {
    const tbody = document.querySelector('#racesTable tbody');
    tbody.innerHTML = '';

    if (!tournamentFilter) {
        showEmptyRaces();
        return;
    }

    const filteredRaces = races.filter(r => r.tournamentId === tournamentFilter);

    if (filteredRaces.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; padding: 40px; color: #999;">No se encontraron carreras</td></tr>';
        return;
    }

    filteredRaces.forEach(race => {
        const categoryName = categories.find(c => c.id === race.categoryId)?.name || 'Unknown';
        const tournamentName = tournaments.find(t => t.id === race.tournamentId)?.name || '-';
        const row = `
            <tr>
                <td>${raceLabel(race)}</td>
                <td>${race.date}</td>
                <td>${race.location}</td>
                <td>${categoryName}</td>
                <td>${tournamentName}</td>
            </tr>
        `;
        tbody.innerHTML += row;
    });
}

function renderResults(raceFilter = '') {
    const tbody = document.querySelector('#resultsTable tbody');
    tbody.innerHTML = '';

    if (!raceFilter) {
        showEmptyResults();
        return;
    }

    const filteredResults = results.filter(r => r.raceId === raceFilter);

    if (filteredResults.length === 0) {
        tbody.innerHTML = '<tr><td colspan="4" style="text-align: center; padding: 40px; color: #999;">No se encontraron resultados</td></tr>';
        return;
    }

    filteredResults.forEach(result => {
        const race = races.find(r => r.id === result.raceId);
        const driver = drivers.find(d => d.id === result.driverId);
        const row = `
            <tr>
                <td>${raceLabel(race)}</td>
                <td>${driver?.name || 'Unknown'}</td>
                <td>${result.position}</td>
                <td>${result.points}</td>
            </tr>
        `;
        tbody.innerHTML += row;
    });
}

function populateFilters() {
    const tournamentFilter = document.getElementById('tournamentFilter');
    const categoryFilter = document.getElementById('categoryFilter');
    const raceFilter = document.getElementById('raceFilter');
    const raceTournamentFilter = document.getElementById('raceTournamentFilter');
    const driverCategoryFilter = document.getElementById('driverCategoryFilter');

    tournamentFilter.innerHTML = '<option value="">Todos los Campeonatos</option>';
    tournaments.forEach(t => {
        tournamentFilter.innerHTML += `<option value="${t.id}">${t.name}</option>`;
    });

    categoryFilter.innerHTML = '<option value="">Todas las Categorías</option>';
    categories.forEach(cat => {
        categoryFilter.innerHTML += `<option value="${cat.id}">${cat.name}</option>`;
    });

    raceFilter.innerHTML = '<option value="">Todas las Carreras</option>';
    races.forEach(race => {
        raceFilter.innerHTML += `<option value="${race.id}">${raceLabel(race)}${race.date ? ` (${race.date})` : ''}</option>`;
    });

    raceTournamentFilter.innerHTML = '<option value="">Todos los Campeonatos</option>';
    tournaments.forEach(t => {
        raceTournamentFilter.innerHTML += `<option value="${t.id}">${t.name}</option>`;
    });

    driverCategoryFilter.innerHTML = '<option value="">Todas las Categorías</option>';
    categories.forEach(cat => {
        driverCategoryFilter.innerHTML += `<option value="${cat.id}">${cat.name}</option>`;
    });

    tournamentFilter.addEventListener('change', (e) => {
        const tournamentId = e.target.value;
        const categoryId = categoryFilter.value;
        if (tournamentId && categoryId) {
            loadStandings(categoryId, tournamentId);
        } else {
            showEmptyStandings();
        }
    });

    categoryFilter.addEventListener('change', (e) => {
        const categoryId = e.target.value;
        const tournamentId = tournamentFilter.value;
        if (categoryId && tournamentId) {
            loadStandings(categoryId, tournamentId);
        } else {
            showEmptyStandings();
        }
    });

    raceFilter.addEventListener('change', (e) => {
        renderResults(e.target.value);
    });

    raceTournamentFilter.addEventListener('change', (e) => {
        renderRaces(e.target.value);
    });

    driverCategoryFilter.addEventListener('change', (e) => {
        renderDrivers(e.target.value);
    });
}

function viewTournamentStandings(tournamentId, tournamentName) {
    switchTab('standings');
    document.getElementById('tournamentFilter').value = tournamentId;
    loadStandings('', tournamentId);
}

let allGalleryItems = [];

function loadYouTubeGallery() {
    // All media content - mark each with platform type
    allGalleryItems = [
        // YouTube videos
        { id: 'GSb9brhovuk', title: 'Una prueba en el circuito Súper-Prime en el Autódromo la Isla Pelequen', date: '29 de Junio, 2026', timestamp: new Date('2026-06-29'), platform: 'youtube' },
        { id: 'hVFjXzNeNus', title: 'FINAL CAMPEONATO DE VERANO 2025 CAD LA ISLA DE PELEQUEN', date: '16 de Junio, 2025', timestamp: new Date('2025-06-16'), platform: 'youtube' },
        { id: 'qmtgJlWfZt0', title: 'Autodromo La Isla de Pelequén vivo su tercera fecha del Campeonato', date: '28 de Marzo, 2025', timestamp: new Date('2025-03-28'), platform: 'youtube' },
        { id: '9jKAN2U4lDs', title: 'Primera fecha Campeonato de verano Autodromo La Isla de Pelequen', date: '3 de Febrero, 2025', timestamp: new Date('2025-02-03'), platform: 'youtube' },
        { id: '1pf8KIkWzBg', title: 'Inauguración Autodromo La Isla de Pelequen', date: '28 de Diciembre, 2024', timestamp: new Date('2024-12-28'), platform: 'youtube' },

        // Instagram reels
        { id: 'DaO06XLt1Xb', title: 'Autódromo La Isla', date: '8 de Julio, 2026', timestamp: new Date('2026-07-08'), platform: 'instagram' },
        { id: 'DZIbKrjxRXx', title: 'Autódromo La Isla', date: '15 de Marzo, 2025', timestamp: new Date('2025-03-15'), platform: 'instagram' },
        { id: 'DYss1Rutc17', title: 'Autódromo La Isla', date: '20 de Febrero, 2025', timestamp: new Date('2025-02-20'), platform: 'instagram' },
        { id: 'DXIuHPcjXfa', title: 'Autódromo La Isla', date: '25 de Enero, 2025', timestamp: new Date('2025-01-25'), platform: 'instagram' },

        // Facebook posts
        { id: '17s6Dro68X', url: 'https://www.facebook.com/share/v/17s6Dro68X/', title: 'Video - Autódromo La Isla', date: '29 de Junio, 2026', timestamp: new Date('2026-06-29'), platform: 'facebook', type: 'video' },
        { id: '1EUHfqbscn', url: 'https://www.facebook.com/share/r/1EUHfqbscn/', title: 'Video - Autódromo La Isla', date: '11 de Junio, 2026', timestamp: new Date('2026-06-11'), platform: 'facebook', type: 'video' },
        { id: 'pfbid0XBTFgwAYynQryNrLZri5BDvEjK2YwhwseicGdyTB781kKyo2a9qHc3Gj3r5ztLSal', embedUrl: 'https://www.facebook.com/plugins/post.php?href=https%3A%2F%2Fwww.facebook.com%2Fpermalink.php%3Fstory_fbid%3Dpfbid0XBTFgwAYynQryNrLZri5BDvEjK2YwhwseicGdyTB781kKyo2a9qHc3Gj3r5ztLSal%26id%3D100077403245888&show_text=true&width=500', title: 'Autódromo La Isla - Facebook', date: '8 de Junio, 2026', timestamp: new Date('2026-06-08'), platform: 'facebook', type: 'post' }
    ];

    // Sort by date (newest first)
    allGalleryItems.sort((a, b) => b.timestamp - a.timestamp);

    setupGalleryFilters();
    renderGallery('youtube');
}

function setupGalleryFilters() {
    const filterButtons = document.querySelectorAll('.social-btn[data-filter]');
    filterButtons.forEach(btn => {
        btn.addEventListener('click', () => {
            // Remove active class from all buttons
            filterButtons.forEach(b => b.classList.remove('active'));
            // Add active class to clicked button
            btn.classList.add('active');
            // Filter gallery
            const filter = btn.getAttribute('data-filter');
            renderGallery(filter);
        });
    });
}

function renderGallery(filter) {
    const galleryContainer = document.getElementById('video-gallery');

    // Filter items based on platform
    const filteredItems = filter === 'all'
        ? allGalleryItems
        : allGalleryItems.filter(item => item.platform === filter);

    if (filteredItems.length === 0) {
        galleryContainer.innerHTML = '<p style="text-align: center; color: #999;">No hay contenido disponible para esta plataforma.</p>';
        return;
    }

    galleryContainer.innerHTML = '';

    filteredItems.forEach(item => {
        const videoItem = document.createElement('div');
        videoItem.className = 'video-item';

        // Render based on platform
        if (item.platform === 'youtube') {
            videoItem.innerHTML = `
                <iframe
                    src="https://www.youtube.com/embed/${item.id}"
                    title="${item.title}"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowfullscreen>
                </iframe>
                <div class="video-info">
                    <h3>${item.title}</h3>
                    <p class="video-date"><strong>📅 ${item.date}</strong></p>
                </div>
            `;
        } else if (item.platform === 'instagram') {
            videoItem.innerHTML = `
                <iframe
                    src="https://www.instagram.com/reel/${item.id}/embed"
                    frameborder="0"
                    scrolling="no"
                    allowtransparency="true"
                    style="width: 100%; min-height: 400px; border: none;">
                </iframe>
                <div class="video-info">
                    <h3>${item.title}</h3>
                    <p class="video-date"><strong>📅 ${item.date}</strong></p>
                </div>
            `;
        } else if (item.platform === 'facebook') {
            if (item.type === 'video') {
                // Clickable preview card for videos
                videoItem.innerHTML = `
                    <a href="${item.url}" target="_blank" class="facebook-video-link">
                        <div class="facebook-video-preview">
                            <div class="facebook-play-icon">▶</div>
                            <div class="facebook-overlay">
                                <span>Ver video en Facebook</span>
                            </div>
                        </div>
                    </a>
                    <div class="video-info">
                        <h3>${item.title}</h3>
                        <p class="video-date"><strong>📅 ${item.date}</strong></p>
                    </div>
                `;
            } else {
                // Embed for regular posts
                videoItem.innerHTML = `
                    <iframe
                        src="${item.embedUrl}"
                        style="width: 100%; min-height: 400px; border: none; overflow: hidden;"
                        scrolling="no"
                        frameborder="0"
                        allowfullscreen="true"
                        allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share">
                    </iframe>
                    <div class="video-info">
                        <h3>${item.title}</h3>
                        <p class="video-date"><strong>📅 ${item.date}</strong></p>
                    </div>
                `;
            }
        }

        galleryContainer.appendChild(videoItem);
    });
}

async function loadCalendar() {
    try {
        const [tournamentsResponse, stagesResponse] = await Promise.all([
            fetch(`${API_BASE}/tournaments`),
            fetch(`${API_BASE}/stages`)
        ]);
        renderCalendar(await tournamentsResponse.json(), await stagesResponse.json());
    } catch (error) {
        console.error('Error loading calendar:', error);
        document.getElementById('calendario-list').innerHTML = '<p style="text-align: center; color: #999;">Error al cargar el calendario</p>';
    }
}

// "2026-11-22" -> "22 de noviembre de 2026". Parsed as a local date: new Date("2026-11-22")
// would be UTC midnight, which in Chile shows the day before.
function formatLongDate(iso) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!match) return '';
    const date = new Date(parseInt(match[1]), parseInt(match[2]) - 1, parseInt(match[3]));
    return date.toLocaleDateString('es-CL', { year: 'numeric', month: 'long', day: 'numeric' });
}

function todayIso() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// The current championship (active in the admin; otherwise the most recent)
// and its Fechas, in date order, with the next one highlighted
function renderCalendar(tournaments, stages) {
    const container = document.getElementById('calendario-list');
    const tournament = (tournaments || []).find(t => t.active === '1')
        || [...(tournaments || [])].sort((a, b) => (b.startDate || '').localeCompare(a.startDate || ''))[0];
    if (!tournament) {
        container.innerHTML = '<p style="text-align: center; color: #999;">No hay campeonatos programados</p>';
        return;
    }

    const fechas = (stages || [])
        .filter(s => s.tournamentId === tournament.id)
        .sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999') || parseInt(a.id) - parseInt(b.id));
    const today = todayIso();
    const next = fechas.find(s => s.date && s.date >= today);

    const fechasHTML = fechas.length === 0
        ? '<p class="calendar-description">Las fechas se publicarán pronto.</p>'
        : `<div class="calendar-fechas"><h4>Fechas</h4><ul class="fechas-list">${fechas.map(stage => {
            const status = stage === next ? 'next' : (stage.date && stage.date < today ? 'past' : '');
            const badge = status === 'next' ? '<span class="fecha-badge">Próxima</span>'
                : status === 'past' ? '<span class="fecha-badge past">Realizada</span>' : '';
            return `<li class="${status}">
                <strong>${stage.name}:</strong> ${stage.date ? formatLongDate(stage.date) : 'Por confirmar'}
                ${stage.location ? `<span class="fecha-location">· ${stage.location}</span>` : ''}
                ${badge}
            </li>`;
        }).join('')}</ul></div>`;

    container.innerHTML = `
        <div class="calendar-card">
            <div class="calendar-header">
                <h3>${tournament.name}</h3>
            </div>
            <div class="calendar-body">
                ${tournament.description ? `<p class="calendar-description">${tournament.description}</p>` : ''}
                <div class="calendar-dates">
                    <div class="calendar-date-item"><strong>📅 Inicio:</strong> ${formatLongDate(tournament.startDate) || '-'}</div>
                    <div class="calendar-date-item"><strong>🏁 Fin:</strong> ${formatLongDate(tournament.endDate) || '-'}</div>
                </div>
                ${fechasHTML}
            </div>
        </div>
    `;
}
