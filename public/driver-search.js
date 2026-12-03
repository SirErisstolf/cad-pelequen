// Driver search by RUT or name, with a pick list. Used by the admin's
// Inscripciones tab and the single Fecha page (inscritos.html).
//
// attachDriverSearch(input, list, options)
//   input   text input where the user types a RUT or part of a name
//   list    empty element where the matches are shown (under the input)
//   options.getDrivers()     current drivers
//   options.getCategories()  categories (to show each driver's category)
//   options.onSelect(driver) a driver was picked
//   options.onCreate({ name, rut })  "Crear piloto nuevo" was picked; name or
//                            rut carry what was typed
// Returns { clear() }.

function searchKey(text) {
    return String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

// Typed text looks like a RUT (digits, dots, hyphen, K) rather than a name
function looksLikeRut(text) {
    return /^[0-9.\-\skK]+$/.test(text) && text.replace(/\D/g, '').length >= 3;
}

function attachDriverSearch(input, list, options) {
    let items = [];       // [{ driver } | { create: { name, rut } }]
    let highlighted = -1;

    const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    })[ch]);

    function close() {
        list.hidden = true;
        list.innerHTML = '';
        items = [];
        highlighted = -1;
    }

    function describe(driver) {
        const category = options.getCategories().find(c => c.id === driver.categoryId);
        return [
            driver.number ? `#${esc(driver.number)}` : '',
            category ? esc(category.name) : '',
            driver.rut ? esc(rutFormat(driver.rut)) : '<em>sin RUT</em>',
            esc(driver.club)
        ].filter(Boolean).join(' · ');
    }

    function render(hint) {
        if (!items.length && !hint) { close(); return; }
        list.innerHTML = (hint ? `<div class="ds-hint">${esc(hint)}</div>` : '') + items.map((item, i) => item.driver
            ? `<div class="ds-item${i === highlighted ? ' ds-active' : ''}" data-i="${i}">
                   <strong>${esc(item.driver.name)}</strong><span>${describe(item.driver)}</span>
               </div>`
            : `<div class="ds-item ds-create${i === highlighted ? ' ds-active' : ''}" data-i="${i}">
                   + Crear piloto nuevo${item.create.name ? ` «${esc(item.create.name)}»` : ` con RUT ${esc(rutFormat(item.create.rut))}`}
               </div>`).join('');
        list.hidden = false;
    }

    function update() {
        const text = input.value.trim();
        highlighted = -1;
        if (!text) { close(); return; }
        const drivers = options.getDrivers();
        if (looksLikeRut(text)) {
            // Part of a RUT: drivers whose RUT starts with it, then those that contain it
            const typed = rutClean(text).replace(/^0+/, '');
            const withRut = drivers.filter(d => d.rut);
            const starts = withRut.filter(d => rutClean(d.rut).startsWith(typed));
            const contains = withRut.filter(d => !starts.includes(d) && rutClean(d.rut).includes(typed));
            const matches = starts.concat(contains).slice(0, 8);
            items = matches.map(driver => ({ driver }));
            const complete = rutIsValid(text);
            const exact = complete && matches.some(d => rutClean(d.rut) === typed);
            // a complete RUT nobody has: offer to create the driver with it
            if (complete && !exact) items.push({ create: { rut: text } });
            highlighted = items.length ? 0 : -1;
            render(matches.length ? '' : complete ? 'No hay pilotos con este RUT.' : 'Ningún RUT coincide… (o escriba un nombre)');
            return;
        }
        if (text.length < 2) { close(); return; }
        const words = searchKey(text).split(' ');
        const matches = drivers
            .filter(d => { const name = searchKey(d.name); return words.every(w => name.includes(w)); })
            .sort((a, b) => {
                const q = searchKey(text);
                const startA = searchKey(a.name).startsWith(q) ? 0 : 1;
                const startB = searchKey(b.name).startsWith(q) ? 0 : 1;
                return startA - startB || a.name.localeCompare(b.name, 'es');
            })
            .slice(0, 8);
        items = matches.map(driver => ({ driver }));
        if (text.length >= 3) items.push({ create: { name: text } });
        if (matches.length) highlighted = 0;
        render(matches.length ? '' : 'No hay pilotos con ese nombre.');
    }

    function choose(i) {
        const item = items[i];
        if (!item) return;
        close();
        if (item.driver) {
            input.value = item.driver.name;
            options.onSelect(item.driver);
        } else {
            options.onCreate(item.create);
        }
    }

    input.setAttribute('autocomplete', 'off');
    input.addEventListener('input', update);
    input.addEventListener('focus', () => { if (input.value.trim()) update(); });
    input.addEventListener('keydown', e => {
        if (list.hidden || !items.length) return;
        if (e.key === 'ArrowDown') { highlighted = (highlighted + 1) % items.length; render(); e.preventDefault(); }
        else if (e.key === 'ArrowUp') { highlighted = (highlighted - 1 + items.length) % items.length; render(); e.preventDefault(); }
        else if (e.key === 'Enter' && highlighted >= 0) { choose(highlighted); e.preventDefault(); }
        else if (e.key === 'Escape') { close(); }
    });
    // mousedown (not click) so it runs before the input loses focus
    list.addEventListener('mousedown', e => {
        const el = e.target.closest('.ds-item');
        if (el) { e.preventDefault(); choose(parseInt(el.dataset.i)); }
    });
    input.addEventListener('blur', () => setTimeout(close, 150));

    return {
        clear() { input.value = ''; close(); }
    };
}
