const express = require('express');
const router = express.Router();
const { readCSV, writeCSV, getNextId, readRaces } = require('../utils/csvHandler');

const FILENAME = 'races.csv';
const HEADERS = [
  { id: 'id', title: 'id' },
  { id: 'categoryId', title: 'categoryId' },
  { id: 'stageId', title: 'stageId' }
];

router.get('/', async (req, res) => {
  try {
    const races = await readRaces();
    res.json(races);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const races = await readRaces();
    const race = races.find(r => r.id === req.params.id);
    if (!race) {
      return res.status(404).json({ error: 'Race not found' });
    }
    res.json(race);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const races = await readCSV(FILENAME);
    const newRace = {
      id: getNextId(races).toString(),
      categoryId: req.body.categoryId,
      stageId: req.body.stageId || ''
    };
    races.push(newRace);
    await writeCSV(FILENAME, races, HEADERS);
    res.status(201).json(newRace);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const races = await readCSV(FILENAME);
    const index = races.findIndex(r => r.id === req.params.id);
    if (index === -1) {
      return res.status(404).json({ error: 'Race not found' });
    }
    races[index] = {
      id: req.params.id,
      categoryId: req.body.categoryId,
      stageId: req.body.stageId || ''
    };
    await writeCSV(FILENAME, races, HEADERS);
    res.json(races[index]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const [races, rows] = await Promise.all([readCSV(FILENAME), readCSV('results.csv')]);
    if (!races.some(r => r.id === req.params.id)) {
      return res.status(404).json({ error: 'Race not found' });
    }
    // Registrations and results point to the race
    const used = rows.filter(r => r.raceId === req.params.id).length;
    if (used) {
      return res.status(409).json({ error: `La carrera tiene ${used} inscripci${used === 1 ? 'ón' : 'ones'}: elimínelas primero` });
    }
    const filtered = races.filter(r => r.id !== req.params.id);
    await writeCSV(FILENAME, filtered, HEADERS);
    res.json({ message: 'Race deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
