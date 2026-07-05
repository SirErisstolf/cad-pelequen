const express = require('express');
const router = express.Router();
const { readCSV } = require('../utils/csvHandler');

router.get('/:categoryId?', async (req, res) => {
  try {
    const results = await readCSV('results.csv');
    const drivers = await readCSV('drivers.csv');
    const races = await readCSV('races.csv');

    const categoryId = req.params.categoryId;

    let filteredDrivers = drivers;
    if (categoryId) {
      filteredDrivers = drivers.filter(d => d.categoryId === categoryId);
    }

    const standings = filteredDrivers.map(driver => {
      const driverResults = results.filter(r => r.driverId === driver.id);
      const totalPoints = driverResults.reduce((sum, r) => sum + parseInt(r.points || 0), 0);
      const racesCount = driverResults.length;

      return {
        driverId: driver.id,
        driverName: driver.name,
        driverNumber: driver.number,
        categoryId: driver.categoryId,
        totalPoints,
        racesCount
      };
    });

    standings.sort((a, b) => b.totalPoints - a.totalPoints);

    res.json(standings);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
