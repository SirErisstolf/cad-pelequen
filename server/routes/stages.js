const express = require('express');
const router = express.Router();
const { readCSV, writeCSV, getNextId, readRaces } = require('../utils/csvHandler');

const FILENAME = 'stages.csv';
const HEADERS = [
  { id: 'id', title: 'id' },
  { id: 'name', title: 'name' },
  { id: 'date', title: 'date' },
  { id: 'location', title: 'location' },
  { id: 'tournamentId', title: 'tournamentId' }
];

function stageFromBody(id, body) {
  return {
    id,
    name: body.name,
    date: body.date || '',
    location: body.location || '',
    tournamentId: body.tournamentId
  };
}

router.get('/', async (req, res) => {
  try {
    let stages = await readCSV(FILENAME);
    if (req.query.tournamentId) {
      stages = stages.filter(s => s.tournamentId === req.query.tournamentId);
    }
    res.json(stages);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const stages = await readCSV(FILENAME);
    const stage = stages.find(s => s.id === req.params.id);
    if (!stage) {
      return res.status(404).json({ error: 'Stage not found' });
    }
    res.json(stage);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/:id/races', async (req, res) => {
  try {
    const races = await readRaces();
    res.json(races.filter(r => r.stageId === req.params.id));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', async (req, res) => {
  try {
    if (!req.body.name || !req.body.tournamentId) {
      return res.status(400).json({ error: 'name and tournamentId are required' });
    }
    const stages = await readCSV(FILENAME);
    const newStage = stageFromBody(getNextId(stages).toString(), req.body);
    stages.push(newStage);
    await writeCSV(FILENAME, stages, HEADERS);
    res.status(201).json(newStage);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    if (!req.body.name || !req.body.tournamentId) {
      return res.status(400).json({ error: 'name and tournamentId are required' });
    }
    const stages = await readCSV(FILENAME);
    const index = stages.findIndex(s => s.id === req.params.id);
    if (index === -1) {
      return res.status(404).json({ error: 'Stage not found' });
    }
    stages[index] = stageFromBody(req.params.id, req.body);
    await writeCSV(FILENAME, stages, HEADERS);
    res.json(stages[index]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const races = await readCSV('races.csv');
    const used = races.filter(r => r.stageId === req.params.id).length;
    if (used > 0) {
      return res.status(409).json({ error: `La fecha tiene ${used} carrera${used === 1 ? '' : 's'}: elimínelas primero` });
    }
    const stages = await readCSV(FILENAME);
    const filtered = stages.filter(s => s.id !== req.params.id);
    if (filtered.length === stages.length) {
      return res.status(404).json({ error: 'Stage not found' });
    }
    await writeCSV(FILENAME, filtered, HEADERS);
    res.json({ message: 'Stage deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
