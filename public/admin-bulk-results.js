// Bulk entry of results: pick a Fecha and a category, then fill in
// position and points for every driver of that category at once.

function showBulkResultForm() {
    const stageSelect = document.getElementById('bulkStage');
    const categorySelect = document.getElementById('bulkCategory');

    stageSelect.innerHTML = '<option value="">Seleccionar Fecha</option>';
    const multipleTournaments = new Set(stages.map(s => s.tournamentId)).size > 1;
    sortedStages().forEach(stage => {
        const tournamentName = tournaments.find(t => t.id === stage.tournamentId)?.name;
        const label = multipleTournaments && tournamentName ? `${stage.name} — ${tournamentName}` : stage.name;
        stageSelect.innerHTML += `<option value="${stage.id}">${label}</option>`;
    });

    categorySelect.innerHTML = '<option value="">Seleccionar Categoría</option>';
    categories.forEach(cat => {
        categorySelect.innerHTML += `<option value="${cat.id}">${cat.name}</option>`;
    });

    // Start from whatever the Resultados filters are set to
    stageSelect.value = document.getElementById('adminResultStageFilter').value;
    categorySelect.value = document.getElementById('adminResultCategoryFilter').value;
    stageSelect.onchange = renderBulkTable;
    categorySelect.onchange = renderBulkTable;

    document.getElementById('resultForm').style.display = 'none';
    openForm('bulkResultForm');
    showBulkMessage('');
    renderBulkTable();
}

function cancelBulkResultForm() {
    document.getElementById('bulkResultForm').style.display = 'none';
}

function bulkSelectedRace() {
    const stageId = document.getElementById('bulkStage').value;
    const categoryId = document.getElementById('bulkCategory').value;
    const race = races.find(r => r.stageId === stageId && r.categoryId === categoryId);
    return { stageId, categoryId, race };
}

function renderBulkTable() {
    const wrapper = document.getElementById('bulkTableWrapper');
    showBulkMessage('');
    const { stageId, categoryId, race } = bulkSelectedRace();

    if (!stageId || !categoryId) {
        wrapper.innerHTML = '<div class="bulk-empty">Seleccione una Fecha y una Categoría para ver los pilotos.</div>';
        return;
    }

    const raceResults = race ? results.filter(r => r.raceId === race.id) : [];
    const registeredIds = new Set(race ? registrations.filter(reg => reg.raceId === race.id).map(reg => reg.driverId) : []);
    const useRegistrations = registeredIds.size > 0;

    // The drivers signed up for this race (Inscripciones). If nobody is signed
    // up yet, fall back to every driver of the category. Anyone who already has
    // a result is always listed, so their result isn't lost.
    const driverIds = useRegistrations
        ? new Set(registeredIds)
        : new Set(drivers.filter(d => (d.categoryIds || []).includes(categoryId)).map(d => d.id));
    raceResults.forEach(r => driverIds.add(r.driverId));

    const rows = [...driverIds]
        .map(id => ({ driver: drivers.find(d => d.id === id), result: raceResults.find(r => r.driverId === id) }))
        .filter(row => row.driver)
        // Drivers with a result first, by position; then the rest by name
        .sort((a, b) =>
            (parseInt(a.result?.position) || 999) - (parseInt(b.result?.position) || 999) ||
            a.driver.name.localeCompare(b.driver.name));

    if (rows.length === 0) {
        wrapper.innerHTML = '<div class="bulk-empty">No hay pilotos en esta categoría.</div>';
        return;
    }

    let note;
    if (!race) {
        note = '<div class="bulk-note">Esta carrera todavía no existe y no tiene inscritos; se muestran todos los pilotos de la categoría. La carrera se creará al guardar.</div>';
    } else if (useRegistrations) {
        note = `<div class="bulk-hint">Mostrando los ${registeredIds.size} piloto${registeredIds.size === 1 ? '' : 's'} inscrito${registeredIds.size === 1 ? '' : 's'} en esta carrera.</div>`;
    } else {
        note = '<div class="bulk-note">Nadie está inscrito en esta carrera todavía; se muestran todos los pilotos de la categoría.</div>';
    }
    wrapper.innerHTML = `
        ${note}
        <table class="bulk-results">
            <thead>
                <tr>
                    <th>Piloto</th>
                    <th>Número</th>
                    <th>Posición</th>
                    <th>Puntos</th>
                </tr>
            </thead>
            <tbody>
                ${rows.map(({ driver, result }) => {
                    // Only registrations with an approved revisión técnica can get a result
                    const reg = race && registrations.find(r => r.raceId === race.id && r.driverId === driver.id);
                    const blocked = Boolean(reg && reg.revision && reg.revision !== 'aprobada' && !result);
                    const lock = blocked ? 'disabled title="Solo inscritos con revisión técnica aprobada"' : '';
                    return `
                    <tr data-driver-id="${driver.id}" data-name="${driver.name.replace(/"/g, '&quot;')}" data-had-result="${result ? 'yes' : ''}">
                        <td>${driver.name}${
                            useRegistrations && !registeredIds.has(driver.id)
                                ? ' <span class="bulk-other-cat">(sin inscripción)</span>'
                                : !useRegistrations && !(driver.categoryIds || []).includes(categoryId)
                                    ? ' <span class="bulk-other-cat">(otra categoría)</span>'
                                    : ''
                        }${blocked ? ` <span class="bulk-other-cat">(revisión ${reg.revision})</span>` : ''}</td>
                        <td>#${driver.number}</td>
                        <td><input type="number" min="1" step="1" class="bulk-position" value="${result ? result.position : ''}" ${lock}></td>
                        <td><input type="number" min="0" step="1" class="bulk-points" value="${result ? result.points : ''}" ${lock}></td>
                    </tr>
                `; }).join('')}
            </tbody>
        </table>
    `;
}

function showBulkMessage(text, isError = false) {
    const box = document.getElementById('bulkMessage');
    box.textContent = text;
    box.hidden = !text;
    box.classList.toggle('error', isError);
}

async function saveBulkResults() {
    const { stageId, categoryId } = bulkSelectedRace();
    if (!stageId || !categoryId) {
        showBulkMessage('Seleccione una Fecha y una Categoría.', true);
        return;
    }

    const entries = [];
    const positions = new Map();
    let toDelete = 0;
    const errors = [];

    document.querySelectorAll('#bulkTableWrapper tr[data-driver-id]').forEach(tr => {
        const name = tr.dataset.name;
        const position = tr.querySelector('.bulk-position').value.trim();
        const points = tr.querySelector('.bulk-points').value.trim();
        tr.classList.remove('bulk-row-error');

        if (!position && !points) {
            if (tr.dataset.hadResult) toDelete++;
            return;
        }
        if (!position || !points) {
            errors.push(`${name}: falta ${!position ? 'la posición' : 'los puntos'}`);
            tr.classList.add('bulk-row-error');
            return;
        }
        if (!/^\d+$/.test(position) || parseInt(position) < 1 || !/^\d+$/.test(points)) {
            errors.push(`${name}: posición y puntos deben ser números enteros`);
            tr.classList.add('bulk-row-error');
            return;
        }
        if (positions.has(position)) {
            errors.push(`Posición ${position} repetida (${positions.get(position)} y ${name})`);
            tr.classList.add('bulk-row-error');
        }
        positions.set(position, name);
        entries.push({ driverId: tr.dataset.driverId, position, points });
    });

    if (errors.length) {
        showBulkMessage(errors.join(' · '), true);
        return;
    }
    if (toDelete > 0 && !confirm(`Se borrará el resultado de ${toDelete} piloto(s) que quedaron vacíos (siguen inscritos). ¿Continuar?`)) {
        return;
    }

    const response = await fetch(`${API_BASE}/results/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stageId, categoryId, entries })
    });
    const data = await response.json();
    if (!response.ok) {
        showBulkMessage(`Error: ${data.error}`, true);
        return;
    }

    await loadAllData();
    renderBulkTable();
    const parts = [`${data.created} nuevos`, `${data.updated} actualizados`, `${data.cleared} borrados`];
    showBulkMessage(`Guardado: ${parts.join(', ')}${data.registered ? `; ${data.registered} inscrito(s) automáticamente` : ''}${data.raceCreated ? ' (carrera creada)' : ''}.`);
}
