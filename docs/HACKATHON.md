# Hackathon material

Demo figures below come from the built-in sample home. Call them sample figures when presenting.

## A. Project description

Bijli Buddy is a web app that helps Pakistani homes and small shops understand their electricity before the bill arrives. Users enter their appliances, a past bill and a meter reading. They get units and rupees for each appliance, a safe daily limit, savings they can act on, a forecast for next month and a load-shedding battery plan. It needs no hardware and works in English and Roman Urdu.

## B. Problem statement

Pakistani households face high electricity bills but see their usage only once a month, when it is too late to change it. The bill does not show which appliance caused it, and general advice does not say what a change is worth. Load-shedding adds a second question: how long will the battery last? Smart meters could help, but many families cannot buy extra hardware. They need a clear answer from what they already have: a bill, a meter and a phone.

## C. Five key innovations

1. **A daily limit, not a monthly surprise.** One meter reading shows how many units a day keep you under your own limit.
2. **Savings you can check.** Each suggestion is a specific change to your appliance, with units and rupees from one simple formula. Accept it and your estimate updates.
3. **A forecast that admits its error.** The model is tested on months it has not seen, and shows its typical miss and reliability.
4. **An assistant that cannot invent savings.** The server does the arithmetic. A Gemini reply with any new number is rejected.
5. **Bills and load-shedding together, in Roman Urdu.** The same appliance list serves savings and battery planning.

## D. Technical architecture

A React and TypeScript frontend calls a FastAPI backend. All calculations are in separate Python services, so each number has one source and is tested. SQLAlchemy stores data in SQLite or PostgreSQL. Scikit-learn runs a linear regression on the user's own bills, with a yearly cycle after 12 months. Robust statistics flag unusual days. Gemini is optional: it recognises appliances in photos and rewords answers, but calculates nothing. Everything ships as one Docker image.

## E. 90-second pitch

> In Pakistan, you find out what your electricity cost after you have already used it.
>
> The bill gives you one big number. It does not say it was the AC. It does not say what to change.
>
> This is Bijli Buddy. You need no smart meter and no new device. You need your last bill, your meter and your phone.
>
> Type the number on your meter. Bijli Buddy tells you: at this pace you will finish at 600 units. Stay under 15 a day, and you finish inside your limit. That is a warning while you can still act.
>
> Then it shows why. In our sample home, the AC is 59% of the units. Two hours less a day saves 84 units, about 4,000 rupees a month. We did not make that number up. It is the AC's wattage, times the hours, times the family's own price per unit.
>
> When the power goes, the same app tells you how long your battery lasts, and what to switch off first.
>
> It forecasts next month and tells you how wrong it might be. It answers questions in Roman Urdu. And our AI is not allowed to invent a number.
>
> Bijli Buddy. Save electricity. Reduce bills. Stay prepared.

## F. Two-minute live demo

Before you start: load the demo once, press **Reset demo**, and close other tabs.

| Time | Do | Say |
|---|---|---|
| 0:00 | First screen. Press **Load Interactive Demo** | "This is a made-up Karachi home. Everything is marked as sample data." |
| 0:10 | Dashboard. Point to the meter | "400 units used, heading for 600, and the limit is 550. The safe figure is 15 a day." |
| 0:25 | Point to the 18 September message | "It noticed one day 61% above normal, and explains why it was flagged." |
| 0:35 | **Save**, then **What-if simulator** | "The AC runs 8 hours." Move the slider to 6. "84 units and Rs 4,066 saved." |
| 0:55 | **Suggestions**. Press **I will do this** on the AC | "Accept it, and progress and estimates update. Undo works too." |
| 1:10 | **Usage**, then **Forecast** | "Next month is about 450 units. It was off by about 22 on months it had not seen." |
| 1:25 | **Backup**. Untick Television | "2 hours 47 minutes becomes 4 hours 7." |
| 1:40 | **Assistant**. Press "How can I save 500 PKR?" | "It answers from this home's data." |
| 1:50 | Switch to **Roman Urdu** | "And it speaks the way people speak." |

If photo recognition is switched on and tested, you can replace the Backup step: **Appliances**, **Add by photo**, a photo of an AC label, then **Add**. Say: "No typing. It reads the label, and I check it before saving."

If the network fails, run it on your laptop. Apart from photo recognition, nothing in the demo needs the internet.

## G. Likely judges' questions

**1. How accurate is the bill estimate?**
It is an estimate, and the app says so. It uses the family's own average price, which already includes last month's taxes and charges. It does not model slabs, fixed charges or fuel adjustments, so the real bill will differ. We did not build in official rates because they change and would go out of date.

**2. Is this real machine learning?**
Yes, and we keep it modest. It is a scikit-learn linear regression on the user's own bills, with a yearly cycle after 12 months. We test it on held-out months and show the error. We do not claim to have trained on national data. The suggestions are rules, because rules can be explained and checked.

**3. Why would people type in readings by hand?**
It takes a few seconds, and one reading a week is enough, because gaps are averaged. There is something useful after the first two entries. The next step would be reading the number from a photo of the meter.

**4. What stops the AI from giving wrong advice?**
Gemini never calculates. From a photo it only names appliances and reads a printed wattage, and the user checks them before saving. In the assistant, the server builds the answer, and Gemini may only reword it. Any reply with a number that is not in our answer is thrown away. Without Gemini, the app still answers.

**5. How do you know it saves money?**
We have not measured real households yet, so we claim estimated savings only. The next step is a pilot: 20 homes, two months, comparing their bills with the same months last year.

## H. Five slides

1. **The problem.** "You see your usage only after you have paid for it." One photo of a bill, with your permission and personal details hidden.
2. **The solution.** The dashboard screenshot. Bill, meter, phone, and no hardware.
3. **Live demo.** Meter, simulator, forecast, backup, Roman Urdu.
4. **How it works.** The architecture diagram, plus "every number is calculated and tested. AI only rewords."
5. **Impact and next steps.** Sample home: up to 122 units a month from free changes. Next: a 20-home pilot, meter photo reading, slab-aware bills. Close with the tagline.
