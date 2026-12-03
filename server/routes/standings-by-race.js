const express = require('express');
const router = express.Router();
const { readCSV, readRaces, readFinishedResults, numberTracker } = require('../utils/csvHandler');

router.get('/tournament/:tournamentId', async (req, res) => {
  try {
    const races = await readRaces();
    const results = await readFinishedResults();
    const drivers = await readCSV('drivers.csv');
    const categories = await readCSV('categories.csv');

    const tournamentId = req.params.tournamentId;

    // Get all races for this tournament
    const tournamentRaces = races.filter(r => r.tournamentId === tournamentId);

    // Group races by category
    const categoriesData = {};

    tournamentRaces.forEach(race => {
      const categoryId = race.categoryId;
      if (!categoriesData[categoryId]) {
        const category = categories.find(c => c.id === categoryId);
        categoriesData[categoryId] = {
          categoryId,
          categoryName: category ? category.name : 'Unknown',
          races: []
        };
      }

      // Get results for this race
      const raceResults = results.filter(r => r.raceId === race.id);

      // Calculate cumulative standings up to this race
      const categoryRaces = tournamentRaces.filter(r => r.categoryId === categoryId);
      const raceIndex = categoryRaces.findIndex(r => r.id === race.id);
      const racesUpToNow = categoryRaces.slice(0, raceIndex + 1);
      const raceIdsUpToNow = racesUpToNow.map(r => r.id);

      const cumulativeResults = results.filter(r => raceIdsUpToNow.includes(r.raceId));
      const numbers = numberTracker(drivers, races);
      cumulativeResults.forEach(r => numbers.see(r));

      const standings = {};
      cumulativeResults.forEach(result => {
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

      categoriesData[categoryId].races.push({
        raceId: race.id,
        raceName: race.name,
        stageName: race.stageName,
        raceDate: race.date,
        standings: standingsArray
      });
    });

    const response = Object.values(categoriesData);
    res.json(response);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
