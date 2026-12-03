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

    // Group by category
    const categoriesData = {};

    tournamentRaces.forEach(race => {
      const categoryId = race.categoryId;
      if (!categoriesData[categoryId]) {
        const category = categories.find(c => c.id === categoryId);
        categoriesData[categoryId] = {
          categoryId,
          categoryName: category ? category.name : 'Unknown',
          races: [],
          drivers: {}
        };
      }

      categoriesData[categoryId].races.push({
        raceId: race.id,
        raceName: race.name,
        stageName: race.stageName,
        raceDate: race.date
      });
    });

    // Get all results for this tournament
    const tournamentRaceIds = tournamentRaces.map(r => r.id);
    const tournamentResults = results.filter(r => tournamentRaceIds.includes(r.raceId));
    // per category: the number from the driver's latest Fecha in that category
    const numbersByCategory = {};
    tournamentResults.forEach(result => {
      const race = tournamentRaces.find(r => r.id === result.raceId);
      if (!numbersByCategory[race.categoryId]) numbersByCategory[race.categoryId] = numberTracker(drivers, races);
      numbersByCategory[race.categoryId].see(result);
    });

    // Build driver standings with race-by-race points
    tournamentResults.forEach(result => {
      const race = tournamentRaces.find(r => r.id === result.raceId);
      const categoryId = race.categoryId;
      const driverId = result.driverId;

      if (!categoriesData[categoryId].drivers[driverId]) {
        const driver = drivers.find(d => d.id === driverId);
        categoriesData[categoryId].drivers[driverId] = {
          driverId,
          driverName: driver ? driver.name : 'Unknown',
          driverNumber: numbersByCategory[categoryId].get(driverId),
          racePoints: {},
          totalPoints: 0
        };
      }

      const points = parseInt(result.points || 0);
      categoriesData[categoryId].drivers[driverId].racePoints[result.raceId] = points;
      categoriesData[categoryId].drivers[driverId].totalPoints += points;
    });

    // Convert to array and sort by total points
    const response = Object.values(categoriesData).map(category => {
      const driversArray = Object.values(category.drivers);
      driversArray.sort((a, b) => b.totalPoints - a.totalPoints);

      return {
        categoryId: category.categoryId,
        categoryName: category.categoryName,
        races: category.races,
        drivers: driversArray
      };
    });

    res.json(response);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
