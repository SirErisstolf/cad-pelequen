const express = require('express');
const router = express.Router();
const { readCSV, writeCSV, getNextId, readRaces, hasResult, RESULTS_HEADERS, REVISION_VALUES } = require('../utils/csvHandler');

// Inscripciones: a driver assigned to a race. Stored in results.csv, as a row
// with empty position and points until the race is run. The race gives the
// Fecha, the tournament (through the Fecha) and the category.
const FILENAME = 'results.csv';
const RACE_HEADERS = [
  { id: 'id', title: 'id' },
  { id: 'categoryId', title: 'categoryId' },
  { id: 'stageId', title: 'stageId' }
];

// Every driver/race row, with its race's Fecha, tournament and category added
router.get('/', async (req, res) => {
  try {
    const [rows, races] = await Promise.all([readCSV(FILENAME), readRaces()]);
    let list = rows.map(row => {
      const race = races.find(r => r.id === row.raceId);
      return {
        id: row.id,
        raceId: row.raceId,
        driverId: row.driverId,
        registeredAt: row.registeredAt || '',
        revision: row.revision || '',
        number: row.number || '',
        hasResult: hasResult(row),
        position: row.position || '',
        points: row.points || '',
        stageId: race ? race.stageId : '',
        tournamentId: race ? race.tournamentId : '',
        categoryId: race ? race.categoryId : ''
      };
    });
    for (const key of ['raceId', 'driverId', 'stageId', 'tournamentId', 'categoryId']) {
      if (req.query[key]) list = list.filter(reg => reg[key] === req.query[key]);
    }
    res.json(list);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Body: { driverId, stageId, categoryId }. Creates the race if it doesn't exist yet.
router.post('/', async (req, res) => {
  try {
    const { driverId, stageId, categoryId } = req.body;
    if (!driverId || !stageId || !categoryId) {
      return res.status(400).json({ error: 'driverId, stageId y categoryId son obligatorios' });
    }
    const [drivers, stages, categories, races, rows, tournaments] = await Promise.all([
      readCSV('drivers.csv'), readCSV('stages.csv'), readCSV('categories.csv'),
      readCSV('races.csv'), readCSV(FILENAME), readCSV('tournaments.csv')
    ]);
    const driver = drivers.find(d => d.id === String(driverId));
    if (!driver) {
      return res.status(400).json({ error: 'Piloto no encontrado' });
    }
    const stage = stages.find(s => s.id === String(stageId));
    if (!stage) {
      return res.status(400).json({ error: 'Fecha no encontrada' });
    }
    const tournament = tournaments.find(t => t.id === stage.tournamentId);
    if (!tournament || tournament.active !== '1') {
      return res.status(400).json({ error: 'El campeonato de esta fecha no está activo' });
    }
    if (!categories.some(c => c.id === String(categoryId))) {
      return res.status(400).json({ error: 'Categoría no encontrada' });
    }

    let race = races.find(r => r.stageId === String(stageId) && r.categoryId === String(categoryId));
    if (race && rows.some(row => row.raceId === race.id && row.driverId === String(driverId))) {
      return res.status(409).json({ error: 'El piloto ya está inscrito en esta fecha y categoría' });
    }
    let raceCreated = false;
    if (!race) {
      race = { id: getNextId(races).toString(), categoryId: String(categoryId), stageId: String(stageId) };
      races.push(race);
      await writeCSV('races.csv', races, RACE_HEADERS);
      raceCreated = true;
    }

    const row = {
      id: getNextId(rows).toString(),
      raceId: race.id,
      driverId: String(driverId),
      position: '',
      points: '',
      registeredAt: new Date().toISOString().slice(0, 10),
      revision: 'pendiente',
      number: driver.number || '' // the car number used in this Fecha
    };
    rows.push(row);
    await writeCSV(FILENAME, rows, RESULTS_HEADERS);
    res.status(201).json({ id: row.id, raceId: row.raceId, driverId: row.driverId, registeredAt: row.registeredAt, revision: row.revision, number: row.number, raceCreated });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Sets the revisión técnica. Body: { revision: 'pendiente' | 'aprobada' | 'rechazada' }
router.put('/:id/revision', async (req, res) => {
  try {
    const revision = String(req.body.revision || '');
    if (REVISION_VALUES.indexOf(revision) === -1) {
      return res.status(400).json({ error: 'Revisión inválida' });
    }
    const rows = await readCSV(FILENAME);
    const row = rows.find(r => r.id === req.params.id);
    if (!row) {
      return res.status(404).json({ error: 'Inscripción no encontrada' });
    }
    // Once there's a result the revision is what made it count: keep it fixed
    if (hasResult(row)) {
      return res.status(409).json({ error: 'El piloto ya tiene resultado: la revisión técnica no se puede cambiar' });
    }
    row.revision = revision;
    await writeCSV(FILENAME, rows, RESULTS_HEADERS);
    res.json({ id: row.id, revision });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Moves the registration to another category of the same Fecha (creating
// that race if needed). Body: { categoryId }. Not allowed once there's a result.
router.put('/:id/category', async (req, res) => {
  try {
    const categoryId = String(req.body.categoryId || '');
    const [rows, races, categories] = await Promise.all([
      readCSV(FILENAME), readCSV('races.csv'), readCSV('categories.csv')
    ]);
    const row = rows.find(r => r.id === req.params.id);
    if (!row) {
      return res.status(404).json({ error: 'Inscripción no encontrada' });
    }
    if (hasResult(row)) {
      return res.status(409).json({ error: 'El piloto ya tiene resultado en esta carrera; no se puede cambiar la categoría' });
    }
    if (!categories.some(c => c.id === categoryId)) {
      return res.status(400).json({ error: 'Categoría no encontrada' });
    }
    const currentRace = races.find(r => r.id === row.raceId);
    if (!currentRace) {
      return res.status(400).json({ error: 'Carrera no encontrada' });
    }
    if (currentRace.categoryId === categoryId) {
      return res.json({ id: row.id, raceId: row.raceId, categoryId });
    }
    let race = races.find(r => r.stageId === currentRace.stageId && r.categoryId === categoryId);
    if (race && rows.some(r => r.raceId === race.id && r.driverId === row.driverId)) {
      return res.status(409).json({ error: 'El piloto ya está inscrito en esa categoría en esta fecha' });
    }
    if (!race) {
      race = { id: getNextId(races).toString(), categoryId, stageId: currentRace.stageId };
      races.push(race);
      await writeCSV('races.csv', races, RACE_HEADERS);
    }
    row.raceId = race.id;
    await writeCSV(FILENAME, rows, RESULTS_HEADERS);
    res.json({ id: row.id, raceId: race.id, categoryId });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Removes the registration. Not allowed once the driver has a result.
router.delete('/:id', async (req, res) => {
  try {
    const rows = await readCSV(FILENAME);
    const row = rows.find(r => r.id === req.params.id);
    if (!row) {
      return res.status(404).json({ error: 'Inscripción no encontrada' });
    }
    if (hasResult(row)) {
      return res.status(409).json({ error: 'El piloto ya tiene resultado en esta carrera; elimine el resultado primero' });
    }
    await writeCSV(FILENAME, rows.filter(r => r.id !== req.params.id), RESULTS_HEADERS);
    res.json({ message: 'Inscripción eliminada' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
