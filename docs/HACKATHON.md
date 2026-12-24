# Hackathon material

Track: **Bijli Buddy, Energy Solutions**. Figures below come from the built-in sample home: 2 kW sanctioned load, protected, six months at or under 200 units. Call them sample figures when presenting. All bill figures are **base estimates**: energy and fixed charges only, without GST, duty, FCA, QTA or surcharges.

## A. Project description

Bijli Buddy is a 200 Unit Guard for Pakistani homes. A protected home that uses 201 units instead of 200 sees its base bill jump from about Rs 2,955 to Rs 7,353. The app reads the meter pace, warns while there are still days left, and shows which change keeps the home under 200. It needs no hardware and works in English and Roman Urdu.

## B. Problem statement

Residential electricity in Pakistan has a cliff at 200 units. A home that stayed at or under 200 for six months is protected and pays Rs 10.54 and Rs 13.01 a unit. One unit more, and every unit is billed at Rs 33.10. The home also loses its protected rates for six months. More than 8.8 million consumers lost protected status in the past year ([ARY News, December 2026](https://arynews.tv/over-8-8-million-electricity-consumers-lose-protected-tariff-status)). Families learn about it from the bill, when it is too late.

## C. Five key innovations

1. **A warning before the cliff.** Meter readings become a projection for the cycle, units left before 200, and safe units a day.
2. **The whole bill, not an average.** The app shows the bill at 200 beside the bill at 201, from the official slab rates.
3. **Cuts ranked by one question: does this keep me under 200?** Each change is priced on the whole bill, counting only the days left.
4. **Recovery tracking.** If a past month crossed 200, the app shows how many months remain until the home is protected again.
5. **AI that reads but never calculates.** Gemini reads photos and rewords answers. Every rupee comes from tested code.

## D. Technical architecture

A React and TypeScript frontend calls a FastAPI backend. `tariff.py` holds the slab rates, protected status and the 200-unit comparison. `usage_history.py` turns meter readings into a projection. `recommendations.py` prices each change. SQLAlchemy stores data in SQLite or PostgreSQL, and scikit-learn forecasts the next month from the user's own bills. Gemini is optional. Everything ships as one Docker image.

## E. 90-second pitch

> In a protected home, 200 units of electricity cost about 2,955 rupees before tax. Unit number 201 makes it 7,353.
>
> One unit. 4,398 rupees. And the home loses its protected rate for six months.
>
> The meter outside does not warn you. The bill tells you after it has happened. More than 88 lakh consumers lost their protected status in the past year.
>
> This is Bijli Buddy, a 200 Unit Guard. You need no smart meter and no new device. Type the number on your meter.
>
> In our sample home, ten days have passed and 71 units are used. That looks safe. It is not. At this pace the month ends at 214 units, and a bill near 7,783.
>
> So the app says what to do. Run the bedroom AC one hour less a day. The month ends near 194. The home stays protected, and the base bill is about 2,890.
>
> These numbers are not from a chatbot. They come from the published slab rates and the family's own meter. Gemini can read a photo and explain an answer in Roman Urdu, but it is not allowed to invent a number.
>
> Bijli Buddy. A warning before the bill arrives.

## F. Two-minute live demo

Before you start: open the site a minute early, because the free server sleeps. Load the demo once, press **Reset demo**, and close other tabs.

| Time | Do | Say |
|---|---|---|
| 0:00 | First screen | "200 units, 2,955 rupees. 201 units, 7,353. This is the cliff." |
| 0:15 | Press **Load Interactive Demo** | "A made-up Karachi home, marked as sample data. Protected for six months." |
| 0:25 | Dashboard meter | "Day 10. 71 units used, heading for 214. The safe pace is 6.4 a day, and they use 7.1." |
| 0:45 | **Save** | "The first suggestion is the one that keeps them under 200. AC from 4 hours to 3. The month ends near 194." |
| 1:00 | Press **I will do this**, then **Dashboard** | "The meter pace still says 214, because that is what was measured. The plan says 194 units and Rs 2,890. The app shows both." |
| 1:20 | **Assistant**. Type "Will I cross 200 units?" | "The server calculates. Gemini only rewords." |
| 1:35 | Switch to **Roman Urdu** | "And it speaks the way people speak." |
| 1:45 | **Backup** | "When the power goes, it also shows how long the battery lasts." |
| 1:55 | Dashboard | "Bijli Buddy. A warning before the bill arrives." |

## G. Likely judges' questions

**1. How accurate is the bill?**
It is a base estimate, and the app says so. It uses the residential slab rates NEPRA published in February 2026, plus fixed charges on the sanctioned load. It leaves out GST, duty, FCA, QTA and surcharges, because they change by month. Beside it, the app still shows an estimate from the family's own last bill, which includes those charges.

**2. K-Electric has a calculator. What is different?**
A calculator tells you the price of units you type in. We tell a family, on day 10, that they are going to cross 200, how many units a day are still safe, and which change prevents it.

**3. Is this real machine learning?**
Yes, and we keep it modest. The next-month forecast is a scikit-learn linear regression on the user's own bills, tested on months it has not seen. The 200-unit warning is plain arithmetic on purpose, because people must be able to check it.

**4. What stops the AI from giving wrong advice?**
Gemini never calculates. It reads photos, and the user checks the values before saving. In the assistant it may only reword an answer the server has worked out. A reply holding a new number is thrown away. Without Gemini, the app still works.

**5. Who is it not for?**
Time of Use and business meters, and homes with a sanctioned load of 5 kW or more, do not get protected rates. For Time of Use and business meters the app keeps its normal estimate and does not show the 200-unit cliff. We have not tested with real households yet. A pilot with 20 homes is the next step.

## H. Five slides

1. **The cliff.** 200 units: Rs 2,955. 201 units: Rs 7,353. Protected status lost for six months.
2. **The guard.** Dashboard screenshot: 71 used, heading for 214, safe pace 6.4 a day.
3. **Live demo.** Warning, AC cut, 194 units, Roman Urdu.
4. **How it works.** Meter to projection to slab engine to ranked cuts. "AI reads and rewords. Code calculates."
5. **Impact and next steps.** 8.8 million consumers lost protected status in a year. Next: a 20-home pilot and reminders to read the meter.

**6. What happens to a home that has already crossed 200?**
The app shows it as unprotected, prices every unit at unprotected rates, and counts the months left to recover. The sample home has never crossed, so the demo shows only the warning. To see it, add a past bill over 200 units on the Bill page.

## Sources

- Slab rates and fixed charges: [NEPRA tariff determination, February 2026](https://www.nepra.org.pk/tariff/Tariff/Ex-WAPDA%20DISCOS/2026/TRF-100%20XWDISCOS%20AND%20KE%20RATIONALIZATION%20OF%20TARIFF%2011-02-2026%202935-57.pdf) and [IESCO tariff guide](https://www.iesco.com.pk/tariff-guide)
- Protected rule: [K-Electric FAQ](https://ke.com.pk/faqs/)
- Consumers who lost protected status: [ARY News](https://arynews.tv/over-8-8-million-electricity-consumers-lose-protected-tariff-status)
