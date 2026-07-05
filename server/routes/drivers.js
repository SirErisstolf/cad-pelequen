const express = require('express');
const router = express.Router();
const { readCSV, writeCSV, getNextId } = require('../utils/csvHandler');

const FILENAME = 'drivers.csv';
const HEADERS = [
  { id: 'id', title: 'id' },
  { id: 'name', title: 'name' },
  { id: 'number', title: 'number' },
  { id: 'categoryId', title: 'categoryId' }
];

router.get('/', async (req, res) => {
  try {
    const drivers = await readCSV(FILENAME);
    res.json(drivers);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const drivers = await readCSV(FILENAME);
    const driver = drivers.find(d => d.id === req.params.id);
    if (!driver) {
      return res.status(404).json({ error: 'Driver not found' });
    }
    res.json(driver);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const drivers = await readCSV(FILENAME);
    const newDriver = {
      id: getNextId(drivers).toString(),
      name: req.body.name,
      number: req.body.number,
      categoryId: req.body.categoryId
    };
    drivers.push(newDriver);
    await writeCSV(FILENAME, drivers, HEADERS);
    res.status(201).json(newDriver);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const drivers = await readCSV(FILENAME);
    const index = drivers.findIndex(d => d.id === req.params.id);
    if (index === -1) {
      return res.status(404).json({ error: 'Driver not found' });
    }
    drivers[index] = {
      id: req.params.id,
      name: req.body.name,
      number: req.body.number,
      categoryId: req.body.categoryId
    };
    await writeCSV(FILENAME, drivers, HEADERS);
    res.json(drivers[index]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const drivers = await readCSV(FILENAME);
    const filtered = drivers.filter(d => d.id !== req.params.id);
    if (filtered.length === drivers.length) {
      return res.status(404).json({ error: 'Driver not found' });
    }
    await writeCSV(FILENAME, filtered, HEADERS);
    res.json({ message: 'Driver deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
