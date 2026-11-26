const fs = require('fs');
const path = require('path');
const csv = require('csv-parser');
const { createObjectCsvWriter } = require('csv-writer');

const dataPath = path.join(__dirname, '../data');

async function readCSV(filename) {
  return new Promise((resolve, reject) => {
    const results = [];
    const filePath = path.join(dataPath, filename);

    fs.createReadStream(filePath)
      .pipe(csv())
      .on('data', (data) => results.push(data))
      .on('end', () => resolve(results))
      .on('error', (error) => reject(error));
  });
}

async function writeCSV(filename, data, headers) {
  const filePath = path.join(dataPath, filename);

  const csvWriter = createObjectCsvWriter({
    path: filePath,
    header: headers
  });

  await csvWriter.writeRecords(data);
}

function getNextId(items) {
  if (items.length === 0) return 1;
  const maxId = Math.max(...items.map(item => parseInt(item.id) || 0));
  return maxId + 1;
}

// Races belong to a stage, and stages belong to a tournament.
// This reads races and adds fields taken from linked rows, so callers don't
// have to join them: tournamentId, stageName, date and location from the
// race's stage, and name from the race's category (races store none of these).
async function readRaces() {
  const [races, stages, categories] = await Promise.all([
    readCSV('races.csv'), readCSV('stages.csv'), readCSV('categories.csv')
  ]);
  return races.map(race => {
    const stage = stages.find(s => s.id === race.stageId);
    const category = categories.find(c => c.id === race.categoryId);
    return {
      ...race,
      name: category ? category.name : '',
      date: stage ? stage.date : '',
      location: stage ? stage.location : '',
      tournamentId: stage ? stage.tournamentId : '',
      stageName: stage ? stage.name : ''
    };
  });
}

// results.csv has one row per driver per race. Empty position and points
// means the driver is registered but has no result yet.
const RESULTS_HEADERS = [
  { id: 'id', title: 'id' },
  { id: 'raceId', title: 'raceId' },
  { id: 'driverId', title: 'driverId' },
  { id: 'position', title: 'position' },
  { id: 'points', title: 'points' },
  { id: 'registeredAt', title: 'registeredAt' }
];

function hasResult(row) {
  return row.position !== undefined && row.position !== '';
}

// Only the rows that have a result (for standings and result lists)
async function readFinishedResults() {
  const rows = await readCSV('results.csv');
  return rows.filter(hasResult);
}

// Drivers with the categories they race in, worked out from the races they
// are registered for (rows of results.csv), most recent Fecha first:
//   categoryIds: ['6', '1'], lastCategoryId: '6'
async function readDrivers() {
  const [drivers, rows, races] = await Promise.all([
    readCSV('drivers.csv'), readCSV('results.csv'), readRaces()
  ]);
  // (no Object.fromEntries: the live server runs Node 10)
  const raceById = {};
  races.forEach(r => { raceById[r.id] = r; });
  const byDriver = {};
  rows.forEach(row => {
    const race = raceById[row.raceId];
    if (race) (byDriver[row.driverId] = byDriver[row.driverId] || []).push(race);
  });
  return drivers.map(driver => {
    const driverRaces = (byDriver[driver.id] || [])
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || parseInt(b.stageId) - parseInt(a.stageId));
    const categoryIds = [...new Set(driverRaces.map(r => r.categoryId))];
    return { ...driver, categoryIds, lastCategoryId: categoryIds[0] || '' };
  });
}

module.exports = {
  readCSV,
  readDrivers,
  writeCSV,
  getNextId,
  readRaces,
  readFinishedResults,
  hasResult,
  RESULTS_HEADERS
};
