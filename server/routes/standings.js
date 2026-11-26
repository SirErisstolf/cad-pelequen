const express = require('express');
const router = express.Router();
const { readCSV, readRaces, readFinishedResults } = require('../utils/csvHandler');

// Overall standings, or for one category: points from that category's races
router.get('/:categoryId?', async (req, res) => {
  try {
    const [results, drivers, races] = await Promise.all([
      readFinishedResults(), readCSV('drivers.csv'), readRaces()
    ]);
    const categoryId = req.params.categoryId;
    const raceIds = new Set(races.filter(r => !categoryId || r.categoryId === categoryId).map(r => r.id));
    const relevant = results.filter(r => raceIds.has(r.raceId));

    const byDriver = {};
    relevant.forEach(result => {
      (byDriver[result.driverId] = byDriver[result.driverId] || []).push(result);
    });

    const standings = Object.entries(byDriver).map(([driverId, driverResults]) => {
      const driver = drivers.find(d => d.id === driverId);
      return {
        driverId,
        driverName: driver ? driver.name : 'Unknown',
        driverNumber: driver ? driver.number : '',
        categoryId: categoryId || '',
        totalPoints: driverResults.reduce((sum, r) => sum + parseInt(r.points || 0), 0),
        racesCount: driverResults.length
      };
    });

    standings.sort((a, b) => b.totalPoints - a.totalPoints);
    res.json(standings);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
