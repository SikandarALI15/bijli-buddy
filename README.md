# Bijli Buddy

**Save Electricity. Reduce Bills. Stay Prepared.**

Bijli Buddy helps Pakistani homes and small shops see where their electricity goes, estimate the next bill, find savings and plan for load-shedding. It needs no smart meter or extra hardware. It works in English and Roman Urdu.

![Dashboard with sample data](docs/screenshots/dashboard.png)

| What-if simulator | Phone, Roman Urdu |
|---|---|
| ![Simulator](docs/screenshots/simulator.png) | <img src="docs/screenshots/phone-roman-urdu.png" alt="Dashboard on a phone in Roman Urdu" width="240"> |

> All figures are estimates from the user's own entries. This is not an official bill calculator for K-Electric or any other company.

## The problem

- Bills are high, and most people learn the number only when the bill arrives.
- Few people know which appliance uses the most units.
- Generic tips do not say how many rupees a change would save.
- Load-shedding makes it hard to know how long a battery will last.
- Smart meters and energy monitors cost money that many homes do not have.

## The solution

The user enters what they already know: appliances, a past bill and the number on their meter. Bijli Buddy turns that into units, rupees, a daily safe limit, a forecast and a backup plan.

## Features

| Area | What it does |
|---|---|
| Dashboard | Six summary cards, four charts, messages for today, and a meter showing how many units a day keep you under your limit |
| Appliances | Add, edit and delete. Units, share and cost for each, with editable default wattages |
| Bill | Estimate from readings, past bills or a fixed price. Optional Time of Use rates with date and source |
| Save | Suggestions with problem, action, reason, units, rupees and priority. Accept one and the appliance list updates. Undo any time |
| What-if simulator | Move the hours, days or quantity sliders and see the result at once |
| Usage | Meter readings, unusual-use check, next-month forecast, weekly and monthly reports |
| Backup | Battery time, effect of removing each item, comparison of setups |
| Outages | A personal log. No live or official schedule is claimed |
| Assistant | Answers from your data, in both languages. Gemini is optional |

The interface also has light and dark modes, phone and desktop layouts, and a table view for every chart.

## Technology

- **Frontend:** React, TypeScript, Vite, Tailwind CSS, Recharts, Lucide, Axios
- **Backend:** Python, FastAPI, Pydantic, SQLAlchemy
- **Data science:** Pandas, NumPy, Scikit-learn
- **Database:** SQLite locally, PostgreSQL for hosting

## Run it

You need Python 3.12 or newer and Node.js 22 or newer.

**1. Backend**

```bash
cd backend
python -m venv .venv
source .venv/bin/activate        # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload
```

The API runs at http://localhost:8000, with interactive documentation at http://localhost:8000/docs. The SQLite database and its tables are created on first start.

**2. Frontend**, in a second terminal

```bash
cd frontend
npm install
npm run dev
```

Open http://localhost:5173.

**Or use Docker**, which runs everything with PostgreSQL:

```bash
docker compose up --build        # http://localhost:8000
```

### Settings

All optional. Copy `.env.example` to `.env` in the project folder.

| Variable | Purpose |
|---|---|
| `DATABASE_URL` | PostgreSQL address. SQLite is used when empty |
| `CORS_ORIGINS` | Frontend addresses allowed to call the API |
| `GEMINI_API_KEY` | Turns on Gemini rewording. Kept on the server |
| `GEMINI_MODEL` | Gemini model name |

## Demo

Press **Load Interactive Demo** on the first screen. It fills every page with a made-up Karachi home, frozen at 20 September 2026 so it looks the same each time. Demo data is labelled "Sample data", and lives in a separate workspace, so it cannot overwrite your own entries. **Reset demo** starts it again.

A ready script is in [docs/HACKATHON.md](docs/HACKATHON.md).

## Tests

```bash
cd backend && pytest             # calculations, forecast, anomalies, backup, assistant, API
cd frontend && npm run build     # type check and production build
```

To run the backend tests on PostgreSQL, use an **empty** database, because the tests drop its tables:

```bash
TEST_DATABASE_URL=postgresql://user:password@localhost:5432/empty_test_db pytest
```

## More documentation

- [Architecture, database and formulas](docs/ARCHITECTURE.md)
- [API reference](docs/API.md)
- [Deployment](docs/DEPLOYMENT.md)
- [Hackathon pitch, demo script and judges' questions](docs/HACKATHON.md)

## How AI was used

- **Building:** the code, tests, documentation and pitch were written with Claude (Anthropic) through Claude Code, from the team's product brief. Claude also looked up the sources for the default wattages and peak hours.
- **In the app:** the assistant can optionally use the Google Gemini API to reword answers. Gemini never calculates a number, and the app works without it.
- **Not AI:** savings suggestions are written rules. The forecast is a scikit-learn linear regression on the user's own bills.
- **Demo data:** the sample home is invented.

## Known limits

- There are no user accounts. A random private id in the browser links a person to their data, so clearing browser data loses access. Anyone holding that id can open that data.
- Costs use one average price per unit. Real bills have slabs, fixed charges, taxes and fuel adjustments, so a large change in units can move the real bill by more or less than shown.
- An appliance is assumed to draw its full wattage for the hours entered. ACs and refrigerators cycle on and off, so enter the hours they really run.
- The forecast uses only the user's bills. It is not trained on national data and does not know the weather.
- Tables are created automatically, but there are no database migrations yet.
- The Gemini connection is tested with simulated replies, not with a live key.
