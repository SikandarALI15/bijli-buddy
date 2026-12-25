# Bijli Buddy

**Save Electricity. Reduce Bills. Stay Prepared.**

**Live app:** https://bijli-buddy.onrender.com (a free server, so the first visit can take a minute)

Bijli Buddy is a **200 Unit Guard** for Pakistani homes. In a protected home with a 2 kW load, 200 units cost about **Rs 2,955** before tax. Unit 201 makes it **Rs 7,353**, and the home loses its protected rate for six months. The app reads the meter pace, warns while there are still days left, and shows which change keeps the home under 200. It also covers appliance costs, a next-month forecast and load-shedding backup. It needs no extra hardware and works in English and Roman Urdu.

![Dashboard with sample data](docs/screenshots/dashboard.png)

| Savings that keep the home under 200 | Phone, Roman Urdu |
|---|---|
| ![Savings](docs/screenshots/save.png) | <img src="docs/screenshots/phone-roman-urdu.png" alt="Dashboard on a phone in Roman Urdu" width="240"> |

> All figures are estimates from the user's own entries. This is not an official bill calculator for K-Electric or any other company.

## The problem

- A protected home that uses 201 units instead of 200 pays a much higher rate on every unit, and loses protected status for six months.
- Bills are high, and most people learn the number only when the bill arrives.
- Few people know which appliance uses the most units.
- Generic tips do not say how many rupees a change would save.
- Load-shedding makes it hard to know how long a battery will last.
- Smart meters and energy monitors cost money that many homes do not have.

## The solution

The user enters what they already know: appliances, a past bill and the number on their meter. Bijli Buddy turns that into units left before 200, safe units a day, the bill on both sides of the cliff, and the change that prevents it.

## Features

| Area | What it does |
|---|---|
| 200 Unit Guard | Protected status from the last six bills, projected units, safe units a day, the bill at 200 beside 201, and months left to recover. Normal household meters only |
| Dashboard | Six summary cards, four charts, messages for today, and a meter showing how many units a day keep you under your limit |
| How to use | A vertical video with an Urdu voice-over and Roman Urdu and English subtitles, a tour that points at the real buttons, and a five-step guide in English and Roman Urdu, open from the top of every page. First-time visitors are offered the tour and the video |
| Appliances | Add, edit and delete. Units, share and cost for each, with editable default wattages |
| Lower-power products | Open any appliance to search Pakistani shops at that moment for the same kind of product with fewer watts: live price, stock and shop link, with the monthly saving and payback time. Says so when nothing is found, or when fewer watts would not help |
| Add by photo | Photograph an appliance or its label. Google Gemini recognises it, and the user checks the rows before adding them. Shown only when a Gemini key is set |
| Bill | Estimate from readings, past bills or a fixed price. Optional Time of Use rates with date and source |
| Meter and bill photos | Gemini reads the meter number, or the units, amount and month on a bill. The user checks and saves. Shown only when a Gemini key is set |
| Your plan | After you accept a change, the dashboard shows the planned end of the cycle beside the measured pace |
| Bill check | Compares the latest bill with the user's own meter readings and shows the gap in units and rupees |
| Recovery id | A private id that opens the same home on another phone |
| Save | Changes that keep the home under 200 come first, priced on the whole bill. Suggestions with problem, action, reason, units, rupees and priority. Accept one and the appliance list updates. Undo any time |
| What-if simulator | Move the hours, days or quantity sliders and see the result at once |
| Usage | Meter readings, unusual-use check, next-month forecast, weekly and monthly reports |
| Backup | Battery time, effect of removing each item, comparison of setups |
| Outages | A personal log. No live or official schedule is claimed |
| Solar | For homes that use panels and the grid. A combined dashboard shows panels, home and grid for a month, what changed since the month before, rupees saved and payback. Also a bill under an old, new or no agreement, a check of the export credit and panel output, work to move into sunny hours, and cleaning and agreement reminders |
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
| `GEMINI_API_KEY` | Turns on adding appliances by photo, and Gemini rewording in the assistant. Kept on the server |
| `GEMINI_MODEL` | Gemini model name |
| `GEMINI_FALLBACK_MODEL` | Second model for photos when the first is busy or over its quota |

## Demo

Press **Load Interactive Demo** on the first screen. It fills every page with a made-up Karachi home, frozen at 10 September 2026 so it looks the same each time. Demo data is labelled "Sample data", and lives in a separate workspace, so it cannot overwrite your own entries. **Reset demo** starts it again.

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
- **In the app:** with a Google Gemini API key, the app recognises appliances in a photo and rewords assistant answers. From a photo, Gemini reports appliances, a meter number or printed bill values, and a wattage only if it is on a label. Other wattages are the app's editable defaults, marked "Typical watts". Gemini never calculates units, rupees or savings, and the app works without it.
- **Not AI:** savings suggestions are written rules. The forecast is a scikit-learn linear regression on the user's own bills.
- **Demo data:** the sample home is invented.

## Known limits

- There are no user accounts. A random private id in the browser links a person to their data, so clearing browser data loses access unless the recovery id was saved. Anyone holding that id can open that data.
- The app shows two estimates. One uses the average price of the last bill. The other uses official slab rates and fixed charges, as published in February 2026, and leaves out GST, duty, FCA, QTA and surcharges. Later rate changes need an update in `tariff.py`.
- The month that crosses 200 is assumed to be billed fully at unprotected rates. Months without a saved bill are assumed to be at or under 200, and the app says so. Lifeline rates are not included.
- Solar: export rates (Rs 25.32 old, Rs 8.13 new) come from [NEPRA's decision of 5 December 2026](https://nepra.org.pk/tariff/Tariff/Ex-WAPDA%20DISCOS/2026/TRF-100%20XWDISCOS%20PERIODIC%20ADJUSTMENT%203rd%20QUARTER%20OF%20CY%202026%2005-12-2026%2022908-25.pdf) and can be overridden. No published rule was found on how the 200 units are counted for homes with a solar agreement, so the 200 Unit Guard is off for them. Usual panel output covers five cities and is calculated, not measured. Savings compare the energy part of the bill with buying the same units from the grid, and payback assumes the months entered are typical. It has not been tested on real solar bills yet.
- An appliance is assumed to draw its full wattage for the hours entered. ACs and refrigerators cycle on and off, so enter the hours they really run.
- Live product search reads the public product feeds of five shops (MNS, Al Mumtaz, Al Riaz Fans, Super Indus, Japan Electronics) and reuses a reply for 30 minutes. It uses no AI. A product appears only if the shop prints its wattage, so many are left out. For an appliance of type Other or Computer, its name is sent to the shop's search. When no shop answers, a short list copied by hand on 25 December 2026 is shown, marked with that date. The shown voltage is the standard home supply, not a reading.
- The forecast uses only the user's bills. It is not trained on national data and does not know the weather.
- Tables are created automatically, but there are no database migrations yet.
- Photo recognition can be wrong, so nothing is saved until the user has checked it. The photo goes to Google, whose free plan may use it to improve its services. Bijli Buddy does not store it.
- Automated tests use simulated Gemini replies. With a live key, photo reading was checked by hand on a drawn AC label, a drawn meter, a drawn bill and two room photos. It has not been tested on real meters or real bills yet.
