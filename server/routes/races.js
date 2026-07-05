const express = require('express');
const router = express.Router();
const { readCSV, writeCSV, getNextId } = require('../utils/csvHandler');

const FILENAME = 'races.csv';
const HEADERS = [
  { id: 'id', title: 'id' },
  { id: 'name', title: 'name' },
  { id: 'date', title: 'date' },
  { id: 'location', title: 'location' },
  { id: 'categoryId', title: 'categoryId' },
  { id: 'tournamentId', title: 'tournamentId' }
];

router.get('/', async (req, res) => {
  try {
    const races = await readCSV(FILENAME);
    res.json(races);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const races = await readCSV(FILENAME);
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
      name: req.body.name,
      date: req.body.date,
      location: req.body.location,
      categoryId: req.body.categoryId,
      tournamentId: req.body.tournamentId || ''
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
      name: req.body.name,
      date: req.body.date,
      location: req.body.location,
      categoryId: req.body.categoryId,
      tournamentId: req.body.tournamentId || ''
    };
    await writeCSV(FILENAME, races, HEADERS);
    res.json(races[index]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const races = await readCSV(FILENAME);
    const filtered = races.filter(r => r.id !== req.params.id);
    if (filtered.length === races.length) {
      return res.status(404).json({ error: 'Race not found' });
    }
    await writeCSV(FILENAME, filtered, HEADERS);
    res.json({ message: 'Race deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
