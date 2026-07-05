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

module.exports = {
  readCSV,
  writeCSV,
  getNextId
};
