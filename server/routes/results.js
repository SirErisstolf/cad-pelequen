const express = require('express');
const router = express.Router();
const { readCSV, writeCSV, getNextId, readFinishedResults, hasResult, isApproved, RESULTS_HEADERS } = require('../utils/csvHandler');

// results.csv holds one row per driver per race. A row with empty position and
// points is a registration (Inscripción); filling them in makes it a result.
// These endpoints only return rows that have a result; the Inscripciones
// endpoints (/api/registrations) work with every row.
const FILENAME = 'results.csv';
const HEADERS = RESULTS_HEADERS;
const RACE_HEADERS = [
  { id: 'id', title: 'id' },
  { id: 'categoryId', title: 'categoryId' },
  { id: 'stageId', title: 'stageId' }
];

const today = () => new Date().toISOString().slice(0, 10);

// Only registrations with an approved revisión técnica can have a result
const NOT_APPROVED = 'Solo los inscritos con revisión técnica aprobada pueden tener resultado';
const NOT_REGISTERED = 'El piloto no está inscrito en esta carrera: inscríbalo primero';

// ?all=1 (admin) includes results whose revisión técnica is not approved
router.get('/', async (req, res) => {
  try {
    res.json(await readFinishedResults({ all: req.query.all === '1' }));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/race/:raceId', async (req, res) => {
  try {
    const results = await readFinishedResults();
    res.json(results.filter(r => r.raceId === req.params.raceId));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/driver/:driverId', async (req, res) => {
  try {
    const results = await readFinishedResults();
    res.json(results.filter(r => r.driverId === req.params.driverId));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// One result. If the driver is registered for the race, that row gets the
// result; otherwise a new row is added (which also registers the driver).
router.post('/', async (req, res) => {
  try {
    const { raceId, driverId, position, points } = req.body;
    if (!raceId || !driverId || position === undefined || points === undefined || position === '' || points === '') {
      return res.status(400).json({ error: 'raceId, driverId, position y points son obligatorios' });
    }
    const results = await readCSV(FILENAME);
    const rows = results.filter(r => r.raceId === String(raceId) && r.driverId === String(driverId));
    if (rows.some(hasResult)) {
      return res.status(409).json({ error: 'El piloto ya tiene resultado en esta carrera; edítelo en vez de agregar otro' });
    }
    if (!rows[0]) {
      return res.status(409).json({ error: NOT_REGISTERED });
    }
    if (!isApproved(rows[0])) {
      return res.status(409).json({ error: NOT_APPROVED });
    }
    let row = rows[0];
    if (row) {
      row.position = String(position);
      row.points = String(points);
    } else {
      const driver = (await readCSV('drivers.csv')).find(d => d.id === String(driverId));
      row = {
        id: getNextId(results).toString(),
        raceId: String(raceId),
        driverId: String(driverId),
        position: String(position),
        points: String(points),
        registeredAt: today(),
        revision: 'aprobada', // it already has a result, so the car ran
        number: driver ? driver.number : ''
      };
      results.push(row);
    }
    await writeCSV(FILENAME, results, HEADERS);
    res.status(rows[0] ? 200 : 201).json(row);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Bulk entry: set the results of one race (a Fecha + a category) in one write.
// Body: { stageId, categoryId, entries: [{ driverId, position, points }] }
// Drivers in entries get their result; they must be registered in the race
// with an approved revisión técnica.
// Drivers of this race left out of entries keep their registration but their
// result is cleared. The race is created if it doesn't exist yet.
router.post('/bulk', async (req, res) => {
  try {
    const { stageId, categoryId, entries } = req.body;
    if (!stageId || !categoryId || !Array.isArray(entries)) {
      return res.status(400).json({ error: 'stageId, categoryId and entries are required' });
    }

    const [stages, categories, drivers, races, results] = await Promise.all([
      readCSV('stages.csv'), readCSV('categories.csv'), readCSV('drivers.csv'),
      readCSV('races.csv'), readCSV(FILENAME)
    ]);
    if (!stages.some(s => s.id === stageId)) {
      return res.status(400).json({ error: 'Stage not found' });
    }
    if (!categories.some(c => c.id === categoryId)) {
      return res.status(400).json({ error: 'Category not found' });
    }

    const seenDrivers = new Set();
    for (const entry of entries) {
      if (!drivers.some(d => d.id === String(entry.driverId))) {
        return res.status(400).json({ error: `Driver ${entry.driverId} not found` });
      }
      if (seenDrivers.has(String(entry.driverId))) {
        return res.status(400).json({ error: `Driver ${entry.driverId} appears twice` });
      }
      seenDrivers.add(String(entry.driverId));
      if (!/^\d+$/.test(String(entry.position)) || parseInt(entry.position) < 1) {
        return res.status(400).json({ error: `Invalid position for driver ${entry.driverId}` });
      }
      if (!/^\d+$/.test(String(entry.points))) {
        return res.status(400).json({ error: `Invalid points for driver ${entry.driverId}` });
      }
    }

    // Results need registrations, and registering creates the race: no race
    // means nobody is registered here
    const race = races.find(r => r.stageId === stageId && r.categoryId === categoryId);
    const raceCreated = false;
    if (!race) {
      if (entries.length === 0) {
        return res.json({ raceId: null, raceCreated: false, created: 0, updated: 0, cleared: 0, registered: 0 });
      }
      return res.status(409).json({ error: 'Nadie está inscrito en esta fecha y categoría: inscriba a los pilotos primero' });
    }

    const raceRows = results.filter(r => r.raceId === race.id);
    // A driver with more than one row in this race can't be edited here safely
    const counts = {};
    raceRows.forEach(r => { counts[r.driverId] = (counts[r.driverId] || 0) + 1; });
    const doubled = Object.keys(counts).filter(id => counts[id] > 1);
    if (doubled.length) {
      const names = doubled.map(id => {
        const driver = drivers.find(d => d.id === id);
        return driver ? driver.name : id;
      }).join(', ');
      return res.status(409).json({ error: `Esta carrera tiene pilotos con más de un resultado (${names}); corríjalos en la lista de Resultados antes de usar la carga masiva` });
    }

    const notRegistered = [...seenDrivers].filter(id => !raceRows.some(r => r.driverId === id));
    if (notRegistered.length) {
      const names = notRegistered.map(id => {
        const driver = drivers.find(d => d.id === id);
        return driver ? driver.name : id;
      }).join(', ');
      return res.status(409).json({ error: `${NOT_REGISTERED}: ${names}` });
    }

    const notApproved = raceRows.filter(r => seenDrivers.has(r.driverId) && !isApproved(r));
    if (notApproved.length) {
      const names = notApproved.map(r => {
        const driver = drivers.find(d => d.id === r.driverId);
        return driver ? driver.name : r.driverId;
      }).join(', ');
      return res.status(409).json({ error: `${NOT_APPROVED}: ${names}` });
    }

    let created = 0;
    let updated = 0;
    let registered = 0;
    for (const entry of entries) {
      const driverId = String(entry.driverId);
      const position = String(parseInt(entry.position));
      const points = String(parseInt(entry.points));
      const row = raceRows.find(r => r.driverId === driverId);   // always found: checked above
      if (!hasResult(row)) {
        row.position = position;
        row.points = points;
        created++;
      } else if (row.position !== position || row.points !== points) {
        row.position = position;
        row.points = points;
        updated++;
      }
    }
    let cleared = 0;
    for (const row of raceRows) {
      if (!seenDrivers.has(row.driverId) && hasResult(row)) {
        row.position = '';
        row.points = '';
        cleared++;
      }
    }

    await writeCSV(FILENAME, results, HEADERS);
    res.json({ raceId: race.id, raceCreated, created, updated, cleared, registered });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const results = await readCSV(FILENAME);
    const index = results.findIndex(r => r.id === req.params.id);
    if (index === -1) {
      return res.status(404).json({ error: 'Result not found' });
    }
    if (!isApproved(results[index])) {
      return res.status(409).json({ error: NOT_APPROVED });
    }
    results[index] = {
      id: req.params.id,
      raceId: req.body.raceId,
      driverId: req.body.driverId,
      position: req.body.position,
      points: req.body.points,
      registeredAt: results[index].registeredAt || '',
      revision: results[index].revision || '',
      number: results[index].number || ''
    };
    await writeCSV(FILENAME, results, HEADERS);
    res.json(results[index]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Removes the result but keeps the driver registered for the race.
// (To remove the registration too, use DELETE /api/registrations/:id.)
router.delete('/:id', async (req, res) => {
  try {
    const results = await readCSV(FILENAME);
    const row = results.find(r => r.id === req.params.id);
    if (!row) {
      return res.status(404).json({ error: 'Result not found' });
    }
    row.position = '';
    row.points = '';
    await writeCSV(FILENAME, results, HEADERS);
    res.json({ message: 'Resultado eliminado; el piloto sigue inscrito' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
