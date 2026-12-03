const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const SERVER_START_TIME = new Date();

app.use(cors());
app.use(express.json());

// Admin keyword (server/auth.js). The admin pages are gated before the static
// files, so they can't be opened directly; every API change needs it too.
const auth = require('./auth');
app.post('/api/login', auth.login);
app.get('/logout', auth.logout);
const sendPage = file => (req, res) => res.sendFile(path.join(__dirname, '../public', file));
app.get(['/admin', '/admin.html'], auth.requirePage, sendPage('admin.html'));
app.get('/inscritos.html', auth.requirePage, sendPage('inscritos.html'));
app.use('/api', auth.writesNeedAdmin);

app.use(express.static(path.join(__dirname, '../public')));

const driversRouter = require('./routes/drivers');
const racesRouter = require('./routes/races');
const resultsRouter = require('./routes/results');
const categoriesRouter = require('./routes/categories');
const standingsRouter = require('./routes/standings');
const tournamentsRouter = require('./routes/tournaments');
const stagesRouter = require('./routes/stages');
const registrationsRouter = require('./routes/registrations');
const standingsByRaceRouter = require('./routes/standings-by-race');
const detailedStandingsRouter = require('./routes/detailed-standings');

app.use('/api/drivers', driversRouter);
app.use('/api/races', racesRouter);
app.use('/api/results', resultsRouter);
app.use('/api/categories', categoriesRouter);
app.use('/api/standings', standingsRouter);
app.use('/api/tournaments', tournamentsRouter);
app.use('/api/stages', stagesRouter);
app.use('/api/registrations', auth.requireApi, registrationsRouter);
app.use('/api/standings-by-race', standingsByRaceRouter);
app.use('/api/detailed-standings', detailedStandingsRouter);

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    startTime: SERVER_START_TIME,
    uptime: Math.floor(process.uptime()),
    version: '1.0.1'
  });
});

app.get('/api/version', (req, res) => {
  res.json({
    version: 1
  });
});

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

app.get('/clasificaciones', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/landing.html'));
});

app.listen(PORT, () => {
  if (auth.OPEN) console.log('⚠️  ADMIN_OPEN=1: admin without keyword (local testing only)');
  console.log(`🏁 Club Automovilismo Deportivo La Isla de Pelequén running on http://localhost:${PORT}`);
  console.log(`   Public view: http://localhost:${PORT}`);
  console.log(`   Admin panel: http://localhost:${PORT}/admin`);
});
