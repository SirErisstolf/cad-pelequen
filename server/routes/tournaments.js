const express = require('express');
const router = express.Router();
const { readCSV, writeCSV, getNextId, readRaces, readFinishedResults, numberTracker } = require('../utils/csvHandler');

// active: '1' = open for Inscripciones, '0' = not
const isActive = value => value === true || value === 1 || value === '1' || value === 'true';

// Only one tournament is ongoing: activating one deactivates the others
function keepOnlyActive(tournaments, saved) {
  if (saved.active !== '1') return;
  tournaments.forEach(t => { if (t.id !== saved.id) t.active = '0'; });
}

const FILENAME = 'tournaments.csv';
const HEADERS = [
  { id: 'id', title: 'id' },
  { id: 'name', title: 'name' },
  { id: 'description', title: 'description' },
  { id: 'startDate', title: 'startDate' },
  { id: 'endDate', title: 'endDate' },
  { id: 'active', title: 'active' }
];

router.get('/', async (req, res) => {
  try {
    const tournaments = await readCSV(FILENAME);
    res.json(tournaments);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const tournaments = await readCSV(FILENAME);
    const tournament = tournaments.find(t => t.id === req.params.id);
    if (!tournament) {
      return res.status(404).json({ error: 'Tournament not found' });
    }
    res.json(tournament);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/:id/stages', async (req, res) => {
  try {
    const stages = await readCSV('stages.csv');
    res.json(stages.filter(s => s.tournamentId === req.params.id));
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/:id/races', async (req, res) => {
  try {
    const races = await readRaces();
    const tournamentRaces = races.filter(r => r.tournamentId === req.params.id);
    res.json(tournamentRaces);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/:id/standings', async (req, res) => {
  try {
    const races = await readRaces();
    const results = await readFinishedResults();
    const drivers = await readCSV('drivers.csv');

    const categoryId = req.query.categoryId;

    let tournamentRaces = races.filter(r => r.tournamentId === req.params.id);
    if (categoryId) {
      tournamentRaces = tournamentRaces.filter(r => r.categoryId === categoryId);
    }
    const tournamentRaceIds = tournamentRaces.map(r => r.id);

    const tournamentResults = results.filter(r => tournamentRaceIds.includes(r.raceId));
    const numbers = numberTracker(drivers, races);
    tournamentResults.forEach(r => numbers.see(r));

    const standings = {};
    tournamentResults.forEach(result => {
      const driverId = result.driverId;
      if (!standings[driverId]) {
        const driver = drivers.find(d => d.id === driverId);
        standings[driverId] = {
          driverId,
          driverName: driver ? driver.name : 'Unknown',
          driverNumber: numbers.get(driverId),
          totalPoints: 0,
          racesCount: 0
        };
      }
      standings[driverId].totalPoints += parseInt(result.points || 0);
      standings[driverId].racesCount += 1;
    });

    const standingsArray = Object.values(standings);
    standingsArray.sort((a, b) => b.totalPoints - a.totalPoints);

    res.json(standingsArray);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const tournaments = await readCSV(FILENAME);
    const newTournament = {
      id: getNextId(tournaments).toString(),
      name: req.body.name,
      description: req.body.description,
      startDate: req.body.startDate,
      endDate: req.body.endDate,
      active: isActive(req.body.active) ? '1' : '0'
    };
    tournaments.push(newTournament);
    keepOnlyActive(tournaments, newTournament);
    await writeCSV(FILENAME, tournaments, HEADERS);
    res.status(201).json(newTournament);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const tournaments = await readCSV(FILENAME);
    const index = tournaments.findIndex(t => t.id === req.params.id);
    if (index === -1) {
      return res.status(404).json({ error: 'Tournament not found' });
    }
    tournaments[index] = {
      id: req.params.id,
      name: req.body.name,
      description: req.body.description,
      startDate: req.body.startDate,
      endDate: req.body.endDate,
      active: isActive(req.body.active) ? '1' : '0'
    };
    keepOnlyActive(tournaments, tournaments[index]);
    await writeCSV(FILENAME, tournaments, HEADERS);
    res.json(tournaments[index]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const [tournaments, stages] = await Promise.all([readCSV(FILENAME), readCSV('stages.csv')]);
    const tournament = tournaments.find(t => t.id === req.params.id);
    if (!tournament) {
      return res.status(404).json({ error: 'Tournament not found' });
    }
    // Its Fechas point to it
    const used = stages.filter(s => s.tournamentId === req.params.id).length;
    if (used) {
      return res.status(409).json({ error: `${tournament.name} tiene ${used} fecha${used === 1 ? '' : 's'}: elimínelas primero` });
    }
    const filtered = tournaments.filter(t => t.id !== req.params.id);
    await writeCSV(FILENAME, filtered, HEADERS);
    res.json({ message: 'Tournament deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
