# Club Automovilistico Deportivo La Isla de Pelequén

Sistema de gestión de campeonatos, clasificaciones y resultados del Club Automovilistico Deportivo La Isla de Pelequén.

## Features

- **Standings**: View championship standings with points and race count
- **Drivers**: Manage driver information including name, number, and category
- **Races**: Track races with dates, locations, and categories
- **Results**: Record race results with positions and points
- **Categories**: Organize races and drivers by category (Formula 1, GT3, Rally, etc.)

## Tech Stack

- **Backend**: Node.js + Express
- **Frontend**: Vanilla JavaScript, HTML, CSS
- **Data Storage**: CSV files

## Installation

1. Install dependencies:
```bash
npm install
```

2. Start the server:
```bash
npm start
```

3. For development with auto-restart:
```bash
npm run dev
```

4. Open your browser and navigate to:
```
http://localhost:3000
```

## Project Structure

```
cad/
├── server/
│   ├── index.js              # Express server
│   ├── utils/
│   │   └── csvHandler.js     # CSV read/write utilities
│   ├── routes/               # API routes
│   │   ├── categories.js
│   │   ├── drivers.js
│   │   ├── races.js
│   │   ├── results.js
│   │   └── standings.js
│   └── data/                 # CSV data files
│       ├── categories.csv
│       ├── drivers.csv
│       ├── races.csv
│       └── results.csv
├── public/                   # Frontend files
│   ├── index.html
│   ├── style.css
│   └── app.js
└── package.json
```

## API Endpoints

### Categories
- `GET /api/categories` - Get all categories
- `GET /api/categories/:id` - Get category by ID
- `POST /api/categories` - Create new category
- `PUT /api/categories/:id` - Update category
- `DELETE /api/categories/:id` - Delete category

### Drivers
- `GET /api/drivers` - Get all drivers
- `GET /api/drivers/:id` - Get driver by ID
- `POST /api/drivers` - Create new driver
- `PUT /api/drivers/:id` - Update driver
- `DELETE /api/drivers/:id` - Delete driver

### Races
- `GET /api/races` - Get all races
- `GET /api/races/:id` - Get race by ID
- `POST /api/races` - Create new race
- `PUT /api/races/:id` - Update race
- `DELETE /api/races/:id` - Delete race

### Results
- `GET /api/results` - Get all results
- `GET /api/results/race/:raceId` - Get results by race
- `GET /api/results/driver/:driverId` - Get results by driver
- `POST /api/results` - Create new result
- `PUT /api/results/:id` - Update result
- `DELETE /api/results/:id` - Delete result

### Standings
- `GET /api/standings` - Get overall standings
- `GET /api/standings/:categoryId` - Get standings by category

## CSV Data Format

All data is stored in CSV files in the `server/data/` directory. The files can be edited manually or through the web interface.

## License

ISC
