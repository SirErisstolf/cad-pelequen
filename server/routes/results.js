const express = require('express');
const router = express.Router();
const { readCSV, writeCSV, getNextId } = require('../utils/csvHandler');

const FILENAME = 'results.csv';
const HEADERS = [
  { id: 'id', title: 'id' },
  { id: 'raceId', title: 'raceId' },
  { id: 'driverId', title: 'driverId' },
  { id: 'position', title: 'position' },
  { id: 'points', title: 'points' }
];

router.get('/', async (req, res) => {
  try {
    const results = await readCSV(FILENAME);
    res.json(results);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/race/:raceId', async (req, res) => {
  try {
    const results = await readCSV(FILENAME);
    const raceResults = results.filter(r => r.raceId === req.params.raceId);
    res.json(raceResults);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/driver/:driverId', async (req, res) => {
  try {
    const results = await readCSV(FILENAME);
    const driverResults = results.filter(r => r.driverId === req.params.driverId);
    res.json(driverResults);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const results = await readCSV(FILENAME);
    const newResult = {
      id: getNextId(results).toString(),
      raceId: req.body.raceId,
      driverId: req.body.driverId,
      position: req.body.position,
      points: req.body.points
    };
    results.push(newResult);
    await writeCSV(FILENAME, results, HEADERS);
    res.status(201).json(newResult);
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
    results[index] = {
      id: req.params.id,
      raceId: req.body.raceId,
      driverId: req.body.driverId,
      position: req.body.position,
      points: req.body.points
    };
    await writeCSV(FILENAME, results, HEADERS);
    res.json(results[index]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const results = await readCSV(FILENAME);
    const filtered = results.filter(r => r.id !== req.params.id);
    if (filtered.length === results.length) {
      return res.status(404).json({ error: 'Result not found' });
    }
    await writeCSV(FILENAME, filtered, HEADERS);
    res.json({ message: 'Result deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
