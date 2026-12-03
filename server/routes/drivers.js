const express = require('express');
const router = express.Router();
const { readCSV, writeCSV, getNextId, readDrivers } = require('../utils/csvHandler');
const { normalizeRut } = require('../utils/rut');
const { isAdmin, requireApi } = require('../auth');

// Without the admin keyword, drivers are shown without their personal data
function publicView(req, driver) {
  if (isAdmin(req)) return driver;
  const copy = Object.assign({}, driver);
  delete copy.rut;
  delete copy.domicilio;
  return copy;
}

const FILENAME = 'drivers.csv';
const HEADERS = [
  { id: 'id', title: 'id' },
  { id: 'name', title: 'name' },
  { id: 'number', title: 'number' },
  { id: 'categoryId', title: 'categoryId' },
  { id: 'rut', title: 'rut' },
  { id: 'domicilio', title: 'domicilio' },
  { id: 'club', title: 'club' }
];

function plain(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
}

// Standardizes a free-text value (domicilio, club): trims it, and when another
// driver already has the same value ignoring case and accents, reuses that
// spelling so "rengo", "RENGO" and "Rengo" stay one value. New values typed in
// all caps or all lowercase are put in Title Case.
function standardize(value, drivers, field) {
  const text = String(value || '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  const existing = drivers.find(d => d[field] && plain(d[field]) === plain(text));
  if (existing) return existing[field];
  if (text === text.toUpperCase() || text === text.toLowerCase()) {
    return text.toLowerCase().replace(/(^|\s)(\S)/g, (m, sp, ch) => sp + ch.toUpperCase());
  }
  return text;
}

// "12.345.678-9" -> "12345678-9" without checking the check digit; null if it
// doesn't even look like a RUT
function formatRutUnchecked(value) {
  const clean = String(value || '').replace(/[^0-9kK]/g, '').toUpperCase().replace(/^0+/, '');
  if (!/^\d{7,8}[0-9K]$/.test(clean)) return null;
  return `${clean.slice(0, -1)}-${clean.slice(-1)}`;
}

// Checks the RUT in the request body: required, valid, and not used by
// another driver. Returns { rut } or { error }.
// - optional: drivers loaded before RUTs were required may have none; editing
//   them (e.g. a new car number) works without adding one.
// - unverified: a RUT whose check digit doesn't match is stored as is when the
//   client says so explicitly ("RUT por verificar", e.g. a typo in a spreadsheet
//   to correct later). The admin flags those RUTs.
// - current: the driver's stored RUT; sending it back unchanged is always
//   accepted, so a driver with an unverified RUT can still be edited.
function checkRut(value, drivers, ownId, optional, unverified, current) {
  if (!value || !String(value).trim()) {
    return optional ? { rut: '' } : { error: 'El RUT es obligatorio' };
  }
  let rut = normalizeRut(value);
  if (!rut) {
    const raw = formatRutUnchecked(value);
    if (raw && (unverified || raw === current)) rut = raw;
  }
  if (!rut) return { error: 'RUT inválido' };
  const other = drivers.find(d => d.rut === rut && d.id !== ownId);
  if (other) return { error: `El RUT ${rut} ya pertenece a ${other.name}` };
  return { rut };
}

router.get('/', async (req, res) => {
  try {
    const drivers = await readDrivers();
    res.json(drivers.map(d => publicView(req, d)));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Find a driver by RUT, in any format (dots, hyphen, lowercase k)
router.get('/rut/:rut', requireApi, async (req, res) => {
  try {
    const rut = normalizeRut(req.params.rut);
    if (!rut) {
      return res.status(400).json({ error: 'RUT inválido' });
    }
    const drivers = await readDrivers();
    const driver = drivers.find(d => d.rut === rut);
    if (!driver) {
      return res.status(404).json({ error: 'Driver not found', rut });
    }
    res.json(driver);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const drivers = await readDrivers();
    const driver = drivers.find(d => d.id === req.params.id);
    if (!driver) {
      return res.status(404).json({ error: 'Driver not found' });
    }
    res.json(publicView(req, driver));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const drivers = await readCSV(FILENAME);
    const { rut, error } = checkRut(req.body.rut, drivers, null, false, req.body.rutUnverified === true);
    if (error) {
      return res.status(400).json({ error });
    }
    const newDriver = {
      id: getNextId(drivers).toString(),
      name: req.body.name,
      number: req.body.number,
      categoryId: req.body.categoryId || '',
      rut,
      domicilio: standardize(req.body.domicilio, drivers, 'domicilio'),
      club: standardize(req.body.club, drivers, 'club')
    };
    drivers.push(newDriver);
    await writeCSV(FILENAME, drivers, HEADERS);
    res.status(201).json(newDriver);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const drivers = await readCSV(FILENAME);
    const index = drivers.findIndex(d => d.id === req.params.id);
    if (index === -1) {
      return res.status(404).json({ error: 'Driver not found' });
    }
    const { rut, error } = checkRut(req.body.rut, drivers, req.params.id, !drivers[index].rut,
      req.body.rutUnverified === true, drivers[index].rut);
    const others = drivers.filter(d => d.id !== req.params.id);
    if (error) {
      return res.status(400).json({ error });
    }
    drivers[index] = {
      id: req.params.id,
      name: req.body.name,
      number: req.body.number,
      // keep the stored category when the client does not send one
      categoryId: req.body.categoryId !== undefined ? req.body.categoryId : (drivers[index].categoryId || ''),
      rut,
      domicilio: req.body.domicilio !== undefined ? standardize(req.body.domicilio, others, 'domicilio') : (drivers[index].domicilio || ''),
      club: req.body.club !== undefined ? standardize(req.body.club, others, 'club') : (drivers[index].club || '')
    };
    await writeCSV(FILENAME, drivers, HEADERS);
    res.json(drivers[index]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const [drivers, rows] = await Promise.all([readCSV(FILENAME), readCSV('results.csv')]);
    const driver = drivers.find(d => d.id === req.params.id);
    if (!driver) {
      return res.status(404).json({ error: 'Driver not found' });
    }
    // Registrations and results point to the driver: deleting would orphan them
    const mine = rows.filter(r => r.driverId === req.params.id);
    if (mine.length) {
      const withResult = mine.filter(r => r.position !== undefined && r.position !== '').length;
      return res.status(409).json({
        error: `${driver.name} tiene ${mine.length} inscripci${mine.length === 1 ? 'ón' : 'ones'}` +
          (withResult ? ` (${withResult} con resultado)` : '') + ': no se puede eliminar'
      });
    }
    const filtered = drivers.filter(d => d.id !== req.params.id);
    await writeCSV(FILENAME, filtered, HEADERS);
    res.json({ message: 'Driver deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
