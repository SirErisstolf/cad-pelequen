// Revisión técnica of a registration: a colored dropdown that saves on change.
// Used by the inscritos page and the admin's Inscripciones table.
const REVISION_OPTIONS = [
    { value: 'pendiente', label: 'Pendiente' },
    { value: 'aprobada', label: 'Aprobada' },
    { value: 'rechazada', label: 'Rechazada' }
];

// With a result the revision is fixed (it decided whether the result counts):
// shown as a label instead of a dropdown
function revisionSelect(reg) {
    const current = reg.revision || 'pendiente';
    if (reg.hasResult) {
        const label = (REVISION_OPTIONS.find(o => o.value === current) || REVISION_OPTIONS[0]).label;
        return `<span class="revision revision-${current} revision-locked" title="Ya tiene resultado: la revisión técnica no se puede cambiar">${label}</span>`;
    }
    const options = REVISION_OPTIONS.map(o =>
        `<option value="${o.value}" ${o.value === current ? 'selected' : ''}>${o.label}</option>`).join('');
    return `<select class="revision revision-${current}" data-id="${reg.id}" data-value="${current}"
                    aria-label="Revisión técnica" onchange="saveRevision(this)">${options}</select>`;
}

async function saveRevision(select) {
    const previous = select.dataset.value;
    const revision = select.value;
    select.disabled = true;
    try {
        const response = await fetch(`/api/registrations/${select.dataset.id}/revision`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ revision })
        });
        if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error);
        select.dataset.value = revision;
        select.className = `revision revision-${revision}`;
        // let the page react (e.g. the results editor unlocks an approved row)
        select.dispatchEvent(new CustomEvent('revision-saved', { bubbles: true, detail: revision }));
        // keep the in-memory list in sync (admin page)
        if (typeof registrations !== 'undefined') {
            const reg = registrations.find(r => String(r.id) === select.dataset.id);
            if (reg) reg.revision = revision;
        }
    } catch (error) {
        select.value = previous;
        alert(error.message || 'No se pudo guardar la revisión técnica');
    } finally {
        select.disabled = false;
    }
}
