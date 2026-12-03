// Chilean RUT helpers for the browser (same rules as server/utils/rut.js)

function rutClean(value) {
    // Digits only, plus a K allowed as the final (check) character
    const raw = String(value || '').toUpperCase().replace(/[^0-9K]/g, '');
    return raw.slice(0, -1).replace(/K/g, '') + raw.slice(-1);
}

function rutCheckDigit(body) {
    let sum = 0;
    let factor = 2;
    for (let i = body.length - 1; i >= 0; i--) {
        sum += parseInt(body[i]) * factor;
        factor = factor === 7 ? 2 : factor + 1;
    }
    const dv = 11 - (sum % 11);
    return dv === 11 ? '0' : dv === 10 ? 'K' : String(dv);
}

function rutIsValid(value) {
    const clean = rutClean(value).replace(/^0+/, '');
    if (!/^\d{7,8}[0-9K]$/.test(clean)) return false;
    return rutCheckDigit(clean.slice(0, -1)) === clean.slice(-1);
}

// "123456785" -> "12.345.678-5"
function rutFormat(value) {
    const clean = rutClean(value).slice(0, 9);
    if (clean.length <= 1) return clean;
    const body = clean.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return `${body}-${clean.slice(-1)}`;
}

// Format an input as the user types and mark it red while invalid.
// onChange(isValid) is called after every change.
function attachRutInput(input, onChange) {
    const update = () => {
        const caretFromEnd = input.value.length - (input.selectionEnd ?? input.value.length);
        const formatted = rutFormat(input.value);
        if (formatted !== input.value) {
            input.value = formatted;
            const pos = Math.max(0, formatted.length - caretFromEnd);
            try { input.setSelectionRange(pos, pos); } catch (e) { /* not focused */ }
        }
        const valid = rutIsValid(input.value);
        input.classList.toggle('rut-invalid', !valid);
        input.classList.toggle('rut-valid', valid);
        if (onChange) onChange(valid);
    };
    input.addEventListener('input', update);
    input.rutRefresh = update;   // call after setting .value from code
    update();
}

// A stored RUT for display: formatted, with a warning when its check digit
// doesn't match ("por verificar": e.g. a typo copied from a spreadsheet)
function rutLabel(value) {
    if (!value) return '';
    const text = rutFormat(value);
    return rutIsValid(value) ? text
        : `${text} <span class="rut-unverified" title="El dígito verificador no coincide: revise este RUT">⚠ por verificar</span>`;
}
