// Chilean RUT helpers. Stored format: digits without dots, a hyphen,
// and the check digit in uppercase, e.g. "12345678-K".

function cleanRut(value) {
  return String(value || '').replace(/[^0-9kK]/g, '').toUpperCase();
}

function checkDigit(body) {
  let sum = 0;
  let factor = 2;
  for (let i = body.length - 1; i >= 0; i--) {
    sum += parseInt(body[i]) * factor;
    factor = factor === 7 ? 2 : factor + 1;
  }
  const dv = 11 - (sum % 11);
  return dv === 11 ? '0' : dv === 10 ? 'K' : String(dv);
}

// Returns the normalized RUT, or null if it is not a valid RUT
function normalizeRut(value) {
  const clean = cleanRut(value);
  if (!/^\d{7,8}[0-9K]$/.test(clean)) return null;
  const body = clean.slice(0, -1).replace(/^0+/, '');
  const dv = clean.slice(-1);
  if (checkDigit(body) !== dv) return null;
  return `${body}-${dv}`;
}

module.exports = { normalizeRut };
