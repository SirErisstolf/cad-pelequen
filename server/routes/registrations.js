const express = require('express');
const router = express.Router();
const { readCSV, writeCSV, getNextId, readRaces, hasResult, RESULTS_HEADERS } = require('../utils/csvHandler');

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
        hasResult: hasResult(row),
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
    if (!drivers.some(d => d.id === String(driverId))) {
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
      registeredAt: new Date().toISOString().slice(0, 10)
    };
    rows.push(row);
    await writeCSV(FILENAME, rows, RESULTS_HEADERS);
    res.status(201).json({ id: row.id, raceId: row.raceId, driverId: row.driverId, registeredAt: row.registeredAt, raceCreated });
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
