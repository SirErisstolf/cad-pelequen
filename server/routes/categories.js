const express = require('express');
const router = express.Router();
const { readCSV, writeCSV, getNextId } = require('../utils/csvHandler');

const FILENAME = 'categories.csv';
const HEADERS = [
  { id: 'id', title: 'id' },
  { id: 'name', title: 'name' },
  { id: 'description', title: 'description' }
];

router.get('/', async (req, res) => {
  try {
    const categories = await readCSV(FILENAME);
    res.json(categories);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const categories = await readCSV(FILENAME);
    const category = categories.find(c => c.id === req.params.id);
    if (!category) {
      return res.status(404).json({ error: 'Category not found' });
    }
    res.json(category);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const categories = await readCSV(FILENAME);
    const newCategory = {
      id: getNextId(categories).toString(),
      name: req.body.name,
      description: req.body.description
    };
    categories.push(newCategory);
    await writeCSV(FILENAME, categories, HEADERS);
    res.status(201).json(newCategory);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const categories = await readCSV(FILENAME);
    const index = categories.findIndex(c => c.id === req.params.id);
    if (index === -1) {
      return res.status(404).json({ error: 'Category not found' });
    }
    categories[index] = {
      id: req.params.id,
      name: req.body.name,
      description: req.body.description
    };
    await writeCSV(FILENAME, categories, HEADERS);
    res.json(categories[index]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    const [categories, races, drivers] = await Promise.all([
      readCSV(FILENAME), readCSV('races.csv'), readCSV('drivers.csv')
    ]);
    const category = categories.find(c => c.id === req.params.id);
    if (!category) {
      return res.status(404).json({ error: 'Category not found' });
    }
    // Races and drivers' main category point to it
    const raceCount = races.filter(r => r.categoryId === req.params.id).length;
    const driverCount = drivers.filter(d => d.categoryId === req.params.id).length;
    if (raceCount || driverCount) {
      const parts = [];
      if (raceCount) parts.push(`${raceCount} carrera${raceCount === 1 ? '' : 's'}`);
      if (driverCount) parts.push(`${driverCount} piloto${driverCount === 1 ? '' : 's'} con esta categoría principal`);
      return res.status(409).json({ error: `${category.name} tiene ${parts.join(' y ')}: no se puede eliminar` });
    }
    const filtered = categories.filter(c => c.id !== req.params.id);
    await writeCSV(FILENAME, filtered, HEADERS);
    res.json({ message: 'Category deleted successfully' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

module.exports = router;
