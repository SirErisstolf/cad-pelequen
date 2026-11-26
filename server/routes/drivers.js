const express = require('express');
const router = express.Router();
const { readCSV, writeCSV, getNextId } = require('../utils/csvHandler');
const { normalizeRut } = require('../utils/rut');

const FILENAME = 'drivers.csv';
const HEADERS = [
  { id: 'id', title: 'id' },
  { id: 'name', title: 'name' },
  { id: 'number', title: 'number' },
  { id: 'categoryId', title: 'categoryId' },
  { id: 'rut', title: 'rut' }
];

// Checks the RUT in the request body: required, valid, and not used by
// another driver. Returns { rut } or { error }.
function checkRut(value, drivers, ownId) {
  if (!value || !String(value).trim()) return { error: 'El RUT es obligatorio' };
  const rut = normalizeRut(value);
  if (!rut) return { error: 'RUT inválido' };
  const other = drivers.find(d => d.rut === rut && d.id !== ownId);
  if (other) return { error: `El RUT ${rut} ya pertenece a ${other.name}` };
  return { rut };
}

router.get('/', async (req, res) => {
  try {
    const drivers = await readCSV(FILENAME);
    res.json(drivers);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Find a driver by RUT, in any format (dots, hyphen, lowercase k)
router.get('/rut/:rut', async (req, res) => {
  try {
    const rut = normalizeRut(req.params.rut);
    if (!rut) {
      return res.status(400).json({ error: 'RUT inválido' });
    }
    const drivers = await readCSV(FILENAME);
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
    const drivers = await readCSV(FILENAME);
    const driver = drivers.find(d => d.id === req.params.id);
    if (!driver) {
      return res.status(404).json({ error: 'Driver not found' });
    }
    res.json(driver);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const drivers = await readCSV(FILENAME);
    const { rut, error } = checkRut(req.body.rut, drivers, null);
    if (error) {
      return res.status(400).json({ error });
    }
    const newDriver = {
      id: getNextId(drivers).toString(),
      name: req.body.name,
      number: req.body.number,
      categoryId: req.body.categoryId,
      rut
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
    const { rut, error } = checkRut(req.body.rut, drivers, req.params.id);
    if (error) {
      return res.status(400).json({ error });
    }
    drivers[index] = {
      id: req.params.id,
      name: req.body.name,
      number: req.body.number,
      categoryId: req.body.categoryId,
      rut
    };
    await writeCSV(FILENAME, drivers, HEADERS);
    res.json(drivers[index]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const drivers = await readCSV(FILENAME);
    const filtered = drivers.filter(d => d.id !== req.params.id);
    if (filtered.length === drivers.length) {
      return res.status(404).json({ error: 'Driver not found' });
    }
    await writeCSV(FILENAME, filtered, HEADERS);
    res.json({ message: 'Driver deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
