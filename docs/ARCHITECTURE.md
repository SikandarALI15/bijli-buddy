# Architecture

```
Browser (React)  ──  /api, JSON  ──►  FastAPI routes  ──►  Services (pure calculations)
   private workspace id                   │                    │
   language                               ▼                    ▼
                                     SQLAlchemy          Pandas, Scikit-learn
                                          │
                                   SQLite or PostgreSQL        Gemini (optional: photos, wording)
```

Every number is calculated once, on the server. The frontend displays results and checks forms. The one exception is the small unit preview inside the appliance form.

```
backend/app/
  core/       settings, database connection, two-language helper
  models/     database tables
  schemas/    input validation
  services/   business logic, with no web code
  api/        routes and shared request handling
backend/tests/
frontend/src/
  components/ shared interface parts and charts
  pages/      one file per screen
  services/   API client, types, workspace id
  i18n/       English and Roman Urdu
  context/ hooks/ utils/
```

## Database

| Table | Holds | Key rules |
|---|---|---|
| `users` | Anonymous workspace | Only a hash of the browser's id is stored |
| `household_profiles` | City, company, meter type, goal | One per user |
| `tariff_settings` | User's prices, peak hours, source, date, unit limit | One per user |
| `appliances` | Wattage, quantity, hours, days, schedule | Positive wattage, 0 to 24 hours |
| `meter_readings` | Date and reading | One per day, never decreasing |
| `monthly_bills` | Units and amount | One per month |
| `recommendations` | Accepted and hidden suggestions, with old values for undo | Open suggestions are calculated fresh |
| `savings_simulations` | Saved comparisons | |
| `outage_records` | Date, area, times, duration | Handles midnight |
| `battery_configurations` | Battery and loads | |

Every table except `users` belongs to a user, and is deleted with that user.

## Formulas

| Result | Formula |
|---|---|
| Monthly kWh | watts × quantity × hours × days ÷ 1000 |
| Average price | bill amount ÷ units |
| Estimated bill | estimated units × average price |
| Saving | usage now − usage after the change |
| Available Wh | volts × Ah × usable % × efficiency % |
| Backup time | available Wh ÷ total watts |
| Safe units a day | (limit − units used) ÷ days left |

**Which price is used:** the user's fixed price, then the latest bill, then the bill typed at sign-up. With none of these, costs stay hidden. The app never guesses a price.

**Which monthly estimate is used:** meter readings when at least 7 recent days exist, then the appliance list, then the last bill. The screen says which one.

**Time of Use** applies only after the user confirms it and enters both rates. Peak hours come from the user's figure, else the appliance's start time, else an even spread across the day, which is labelled "assumed".

## Data science

**Forecast** (`services/forecast.py`)

| History | Method |
|---|---|
| 12 or more months | Linear regression on time plus a yearly cycle (sine and cosine) |
| 3 to 11 months | Linear regression on time |
| Fewer | Daily average × 30, or the average of the bills |

Each month is predicted by a model that has not seen it (leave-one-out). The average miss is shown as the typical error, and it sets the reliability label together with the amount of history. Results stay between half the lowest and 1.5 times the highest month on record.

**Unusual use** (`services/usage_history.py`): each recent interval is compared with up to 14 earlier ones, and at least 7 are required. A warning needs both 25% above the average and more than three robust standard deviations above the median.

**Suggestions** (`services/recommendations.py`) are rules that propose a specific change to a specific appliance, for example 8 to 6 hours. The saving uses the same formula as the rest of the app. If it cannot be calculated from the user's data, as with standby power, no figure is shown. The total counts only free changes, once per appliance.

**Assistant** (`services/assistant.py`): rules find the topic and build the answer. If Gemini is configured, it receives only the question and that answer, and may reword it. A reply holding any number that is not in the calculated answer is discarded.

**200 Unit Guard** (`services/tariff.py`): a home is protected if none of the six months before this cycle was over 200 units and its sanctioned load is under 5 kW. Protected homes pay Rs 10.54 for units 1 to 100 and Rs 13.01 for 101 to 200. Otherwise one slab rate applies to all units. Fixed charges are the sanctioned load times the slab's rate. Business and Time of Use meters are skipped.

**Cuts near 200** (`guard_cuts` in `services/recommendations.py`): each change is applied to the days left in the cycle, and the whole slab bill is compared before and after. Changes that end at or under 200 are ranked first.

**Bill check** (`HomeState.bill_check`): the latest bill is compared with meter readings that cover at least 80% of its cycle. A gap is flagged above 5 units and 5%.

**Photo recognition** (`services/photo_scan.py`): the browser shrinks the photo, which also removes its location data. The server sends it to Gemini, checks every returned field, and drops anything outside the allowed types and ranges. A wattage counts as "from label" only if Gemini read it in the photo. Otherwise the default for that type is used. The photo is neither stored nor logged.

## Sources for editable defaults

- Wattages: [K-Electric appliance list](https://ke.com.pk/?p=2195). Tube light, iron and "other" are typical values.
- Peak hours: [K-Electric statement reported by Hamariweb, July 2025](https://enews.hamariweb.com/pakistan/did-k-electric-change-peak-hours-official-statement-issued/), checked 24 December 2026. Offered as a button, never applied automatically.
- Slab rates and fixed charges: [NEPRA, February 2026](https://www.nepra.org.pk/tariff/Tariff/Ex-WAPDA%20DISCOS/2026/TRF-100%20XWDISCOS%20AND%20KE%20RATIONALIZATION%20OF%20TARIFF%2011-02-2026%202935-57.pdf) and the [IESCO tariff guide](https://www.iesco.com.pk/tariff-guide). Protected rule: [K-Electric FAQ](https://ke.com.pk/faqs/). Time of Use rates are not built in.

## Security

- Input limits on every field, unknown fields rejected, database constraints behind them.
- Records are looked up only inside the caller's workspace.
- Server errors are logged and hidden from users. Keys stay on the server.
- Allowed web origins are listed explicitly.
- No email, phone, address or meter number is collected.
- Photo recognition is limited to 15 photos an hour per workspace and 150 in total, counted in memory. Nothing else is rate limited, including the assistant, so add limits at the host before a large public launch.
