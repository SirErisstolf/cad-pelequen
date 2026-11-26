function showTournamentForm() {
    document.getElementById('tournamentForm').style.display = 'block';
    document.getElementById('tournamentId').value = '';
    document.getElementById('tournamentName').value = '';
    document.getElementById('tournamentDescription').value = '';
    document.getElementById('tournamentStartDate').value = '';
    document.getElementById('tournamentEndDate').value = '';
    document.getElementById('tournamentActive').checked = false;
}

function cancelTournamentForm() {
    document.getElementById('tournamentForm').style.display = 'none';
}

async function saveTournament() {
    const id = document.getElementById('tournamentId').value;
    const data = {
        name: document.getElementById('tournamentName').value,
        description: document.getElementById('tournamentDescription').value,
        startDate: document.getElementById('tournamentStartDate').value,
        endDate: document.getElementById('tournamentEndDate').value,
        active: document.getElementById('tournamentActive').checked ? '1' : '0'
    };

    const method = id ? 'PUT' : 'POST';
    const url = id ? `${API_BASE}/tournaments/${id}` : `${API_BASE}/tournaments`;

    await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
    });

    cancelTournamentForm();
    loadAllData();
}

function editTournament(id) {
    const tournament = tournaments.find(t => t.id == id);
    document.getElementById('tournamentId').value = tournament.id;
    document.getElementById('tournamentName').value = tournament.name;
    document.getElementById('tournamentDescription').value = tournament.description;
    document.getElementById('tournamentStartDate').value = tournament.startDate;
    document.getElementById('tournamentEndDate').value = tournament.endDate;
    document.getElementById('tournamentActive').checked = tournament.active === '1';
    document.getElementById('tournamentForm').style.display = 'block';
}

async function deleteTournament(id) {
    if (confirm('¿Está seguro que desea eliminar este campeonato?')) {
        await fetch(`${API_BASE}/tournaments/${id}`, { method: 'DELETE' });
        loadAllData();
    }
}
