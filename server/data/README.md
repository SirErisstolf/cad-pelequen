# Data

The CSV files here (drivers with RUT and domicilio, registrations, results,
races, Fechas, championships, categories) are the club's live data. They are
**not in git**, so personal data never reaches GitHub.

- The live server holds the real data. Get a copy with `./deploy.sh --pull-data`.
- `./deploy.sh` deploys code only and never touches the live data.
- `./deploy.sh --with-data` replaces the live CSVs with these local ones. Do it
  only when you know nobody changed data on the live site since your last pull.
- Every deploy first backs up the live data to `backups/` (also not in git).
