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
  { id: 'registeredAt', title: 'registeredAt' },
  { id: 'revision', title: 'revision' },
  { id: 'number', title: 'number' }
];

// Revisión técnica of a registration
const REVISION_VALUES = ['pendiente', 'aprobada', 'rechazada'];

function hasResult(row) {
  return row.position !== undefined && row.position !== '';
}

// Car number shown in standings: each registration stores the number the
// driver used in that Fecha (drivers can change car and number between
// seasons). Feed it the results in scope with see(); get() returns the number
// from the driver's latest Fecha among them, or the driver's current number.
function numberTracker(drivers, races) {
  const latest = {};
  return {
    see(result) {
      const race = races.find(r => r.id === result.raceId);
      const date = (race && race.date) || '';
      const current = latest[result.driverId];
      if (result.number && (!current || date >= current.date)) {
        latest[result.driverId] = { number: result.number, date };
      }
    },
    get(driverId) {
      if (latest[driverId]) return latest[driverId].number;
      const driver = drivers.find(d => d.id === driverId);
      return driver ? driver.number : '';
    }
  };
}

// Only an approved revisión técnica counts. Rows from before the revision
// column existed have no value and count as approved.
function isApproved(row) {
  return !row.revision || row.revision === 'aprobada';
}

// Rows that have a result and count: approved revisión técnica. This feeds
// standings, points and the public result lists. { all: true } also returns
// the not-approved ones (admin lists, which flag them).
async function readFinishedResults(options) {
  const all = Boolean(options && options.all);
  const rows = await readCSV('results.csv');
  return rows.filter(row => hasResult(row) && (all || isApproved(row)));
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
  isApproved,
  numberTracker,
  RESULTS_HEADERS,
  REVISION_VALUES
};
