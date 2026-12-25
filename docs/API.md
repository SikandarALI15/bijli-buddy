# API reference

Interactive documentation with every field is at `/docs` when the backend is running.

- `X-Workspace-Id` header: a random private id, 16 to 64 letters, digits, `-` or `_`. Without it, a shared local workspace is used, which is meant for development only.
- `lang=en` or `lang=ur` (Roman Urdu) sets the language of generated text.
- Errors return `{"detail": "message"}`: 400 bad workspace id, 404 not found, 409 conflict, 422 invalid input.

| Method | Path | Purpose |
|---|---|---|
| GET | `/health` | Health |
| GET | `/api/profile` | Read Profile |
| PUT | `/api/profile` | Save Profile |
| DELETE | `/api/profile` | Delete the workspace and every record in it. |
| POST | `/api/demo/reset` | Load a fresh copy of the synthetic Karachi household. |
| GET | `/api/reference` | Editable default wattages and the reported peak-hour schedule, each with its source. |
| GET | `/api/appliances` | List Appliances |
| GET | `/api/appliances/alternatives` | Saved list of lower-power products for every appliance, with shop, price, saving and date checked. Asks no shop |
| GET | `/api/appliances/{appliance_id}/alternatives` | Live search of Pakistani shops for one appliance. Falls back to the saved list, with `live: false` |
| POST | `/api/appliances` | Add Appliance |
| PUT | `/api/appliances/{appliance_id}` | Update Appliance |
| DELETE | `/api/appliances/{appliance_id}` | Delete Appliance |
| GET | `/api/bills` | List Bills |
| POST | `/api/bills` | Save a monthly bill. Saving the same month again replaces it. |
| DELETE | `/api/bills/{bill_id}` | Delete Bill |
| GET | `/api/tariff` | Read Tariff |
| PUT | `/api/tariff` | Save the user's own prices. Confirming Time of Use also sets the billing type. |
| POST | `/api/bill/estimate` | Estimate a bill from typed values, filling any gap from saved data. |
| POST | `/api/appliances/scan` | Recognise appliances in a photo (`image_base64`, `mime_type`). Saves nothing. 503 without a Gemini key, 429 over the hourly limit. |
| POST | `/api/photos/{meter or bill}` | Read a meter or bill photo. Unreadable values are null. Saves nothing. |
| GET | `/api/bills/check` | Latest bill against meter readings, and protected status. |
| GET | `/api/dashboard` | Read Dashboard |
| GET | `/api/readings` | Newest first. |
| POST | `/api/readings` | Add Reading |
| DELETE | `/api/readings/{reading_id}` | Delete Reading |
| GET | `/api/forecast` | Next-month forecast with its method, tested error and reliability. |
| GET | `/api/anomalies` | Read Anomalies |
| GET | `/api/reports/{period}` | Weekly or monthly totals from meter readings, with appliance and savings rankings. |
| GET | `/api/recommendations` | Open suggestions computed from the current appliance list, plus past decisions. |
| POST | `/api/recommendations/{key}/adopt` | Apply the change to the appliance and count its saving towards the goal. |
| POST | `/api/recommendations/{key}/dismiss` | Dismiss |
| DELETE | `/api/recommendations/history/{row_id}` | Undo Decision |
| POST | `/api/savings/simulate` | What-if comparison for one appliance. Nothing is stored unless save is true. |
| GET | `/api/savings/simulations` | List Simulations |
| DELETE | `/api/savings/simulations/{simulation_id}` | Delete Simulation |
| GET | `/api/assistant` | Assistant Status |
| POST | `/api/assistant` | Answer from the user's data. Gemini, when configured, only rewords the calculated answer. |
| POST | `/api/backup/calculate` | Estimated backup time. An estimate only, not electrical or wiring advice. |
| GET | `/api/backup/configs` | List Configs |
| POST | `/api/backup/configs` | Save a battery setup. Saving the same name again replaces it. |
| DELETE | `/api/backup/configs/{config_id}` | Delete Config |
| GET | `/api/outages` | Outages the user recorded, newest first. There is no official or live feed. |
| POST | `/api/outages` | Add Outage |
| DELETE | `/api/outages/{outage_id}` | Delete Outage |
| GET | `/api/solar` | Solar setup, monthly import and export with bill estimates, and daytime suggestions. |
| PUT | `/api/solar` | Save the agreement type, panel size and an optional export rate. |
| DELETE | `/api/solar` | Forget the panels and every solar month. |
| POST | `/api/solar/cleaned` | Record that the panels were cleaned today. |
| POST | `/api/solar/sample` | Add invented panels to the demo home. 409 for a real home. |
| POST | `/api/solar/months` | Save one billing month. Saving the same month again replaces it. |
| DELETE | `/api/solar/months/{month_id}` | Delete Month |

## Example

```bash
curl -X POST localhost:8000/api/demo/reset
curl localhost:8000/api/appliances

# Use an id from the list above
curl -X POST localhost:8000/api/savings/simulate \
  -H 'Content-Type: application/json' \
  -d '{"appliance_id": 1, "new_hours_per_day": 6}'
```
