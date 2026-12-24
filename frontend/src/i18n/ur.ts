import type { Dict } from './en'

/** Roman Urdu: everyday words, with common English terms (bill, unit, AC) left as people say them. */
export const ur: Dict = {
  tagline: 'Bijli bachayein. Bill ghatayein. Tayyar rahein.',
  nav: {
    dashboard: 'Dashboard', appliances: 'Appliances', bill: 'Bill', save: 'Bachat', usage: 'Istemal', backup: 'Backup',
    outages: 'Load-shedding', assistant: 'Madadgar', settings: 'Settings', more: 'Mazeed', main: 'Main menu',
  },
  common: {
    units: 'units', perMonth: 'mahana', perDay: 'roz', hours: 'ghante', save: 'Save karein', cancel: 'Rehne dein', delete: 'Delete karein',
    edit: 'Tabdeel karein', add: 'Shamil karein', retry: 'Dobara koshish karein', optional: 'zaroori nahi', close: 'Band karein', total: 'Kul', estimate: 'Andaza',
    demoData: 'Namoona data', table: 'Table dekhein', chart: 'Chart dekhein', none: 'Nahi likha', date: 'Tareekh', source: 'Zariya',
    loading: 'Load ho raha hai', theme: 'Light ya dark mode badlein', language: 'Zaban', saved: 'Save ho gaya.', deleted: 'Delete ho gaya.',
    unitsLabel: 'Units (kWh)', costLabel: 'Kharcha (Rs)', amount: 'Bill ki raqam (Rs)', month: 'Mahina', name: 'Naam', actions: 'Kaam',
    notFound: 'Yeh page mojood nahi.', goHome: 'Dashboard par jayein',
  },
  errors: {
    title: 'Yeh load nahi ho saka', connection: 'Server se rabta nahi hua. Internet check karein aur dobara koshish karein.',
    required: 'Yeh likhna zaroori hai.', number: 'Number likhein.', integer: 'Poora number likhein.',
    above: (n) => `${n} se zyada hona chahiye.`, min: (n) => `Kam az kam ${n} hona chahiye.`, max: (n) => `${n.toLocaleString('en-US')} se zyada nahi ho sakta.`,
    bothRates: 'Dono rates aur dono waqt likhein.', crash: 'Is page par kuch masla ho gaya.',
  },
  demo: {
    banner: (date) => `Yeh Karachi ka ek farzi ghar hai. Data ${date} tak ka hai.`, exit: 'Apna data istemal karein', reset: 'Demo dobara shuru karein', load: 'Interactive Demo Dekhein', resetDone: 'Demo dobara shuru ho gaya.',
  },
  welcome: {
    title: 'Bill aane se pehle jaan lein ke kitna aye ga',
    intro: '2 kW ke protected ghar mein 200 units taqreeban Rs 2,955 ke hain, tax ke baghair. 201wan unit isay Rs 7,353 kar deta hai. Bijli Buddy pehle hi bata deta hai, jab aap 200 par ruk sakte hain. Sirf meter aur phone chahiye.',
    own: 'Apne ghar se shuru karein', continue: 'Apne ghar par wapas jayein', demoNote: 'Demo ka data farzi hai. Aap ka apna data alag rehta hai.',
    points: [
      ['Dekhein zyada bijli kaun leta hai', 'AC, pankhay aur fridge likhein. Har cheez ke units aur rupay dekhein.'],
      ['200 ke andar rahein', 'Meter reading likhein. Jaan lein ke roz kitne units theek hain.'],
      ['Load-shedding ki tayyari karein', 'Dekhein UPS kitni der chalega aur pehle kya band karna hai.'],
    ],
    sample: 'Namoona meter', privacy: 'Na sign-up, na phone number, na email. Yeh sirf andazay hain, kisi bijli company ka official bill nahi.',
  },
  onboarding: {
    title: 'Apne ghar ki maloomat', step: (n, total) => `Qadam ${n}, kul ${total}`, note: 'Yahan kuch bhi likhna zaroori nahi. Baad mein badal sakte hain.', steps: ['Aap ke baare mein', 'Aap ka connection', 'Aap ka pichla bill'],
    next: 'Aagay', back: 'Peechay', finish: 'Mukammal karein', skip: 'Yeh qadam chhor dein', lastBillNote: 'Units aur raqam aap ke pichlay bill par likhi hoti hai. Is se aap ka average rate nikalta hai.',
  },
  profile: {
    name: 'Aap ka naam', city: 'Shehar', provider: 'Bijli ki company', account: 'Account ki qisam', household: 'Ghar', business: 'Dukaan ya chota karobar', people: 'Ghar ke afraad', meter: 'Meter ki qisam', single_phase: 'Single phase', three_phase: 'Three phase',
    billing: 'Billing ki qisam', normal: 'Normal', tou: 'Time of Use (peak aur off-peak)', touHint: 'Agar aap ke bill par peak aur off-peak units alag likhe hain to yeh chunein. Rates baad mein Bill page par likhein.',
    load: 'Sanctioned load (kW)', loadHint: 'Bill par likha hota hai. Is se fixed charges nikalte hain.', prevUnits: 'Pichlay bill ke units', prevBill: 'Pichlay bill ki raqam (Rs)', goal: 'Bachat ka hadaf (%)', other: 'Koi aur', choose: 'Chunein',
  },
  dashboard: {
    hello: (name) => (name ? `Assalam-o-Alaikum, ${name}` : 'Aap ki bijli, ek nazar mein'), asOf: (date) => `${date} tak`,
    estUnits: 'Mahine ke units ka andaza', estCost: 'Mahine ke kharche ka andaza', previous: 'Pichla mahina', savings: 'Mahine ki mumkin bachat', top: 'Sab se zyada bijli lene wali cheez', progress: 'Bachat ka safar',
    basis: { meter: 'Aap ki meter readings se', appliances: 'Aap ki appliances ki list se', last_bill: 'Pichlay bill ke barabar', readings: 'Aap ki likhi readings se', none: 'Appliances ya readings likhein' },
    noPrice: 'Rupay dekhne ke liye bill likhein', atRate: (rate) => `Rs ${rate} fi unit ke hisaab se`, vsPrevious: (value, up) => `Is mahine ${value}% ${up ? 'zyada' : 'kam'}`, noPrevious: 'Apna pichla bill likhein',
    savingsNote: (count) => `${count} muft tabdeeliyon se`, noSavings: 'Bachat ke liye appliances likhein', topNote: (units, share) => `${units} units, list ka ${share}%`, noTop: 'Apni appliances likhein',
    progressNote: (done, goal) => `Mahine ke ${goal} mein se ${done} units bachaye`, progressEmpty: 'Shuru karne ke liye koi mashwara maanein', attention: 'Aaj in baaton par dhyan dein', allGood: 'Filhaal sab theek hai.',
    daily: 'Roz ka istemal', dailyNote: 'Pichlay 30 din, meter readings se', monthly: 'Mahana istemal', monthlyNote: 'Bills, aur is mahine ka andaza', breakdown: 'Units kahan ja rahe hain', breakdownNote: 'Har cheez ke mahana units', trend: 'Mahana bill', trendNote: 'Bills ki raqam, aur is mahine ka andaza',
    average: 'Average', unusual: 'Bohat zyada istemal wala din', billed: 'Bills se', estimated: 'Is mahine ka andaza', spread: 'Do readings ke darmiyan ka average',
    setupTitle: 'Setup mukammal karein', setup: [['Appliances likhein', 'Pata chalega sab se zyada bijli kaun leta hai.'], ['Purana bill likhein', 'Units ke saath rupay bhi nazar ayenge.'], ['Do meter readings likhein', 'Roz ka istemal dekhein.']],
    emptyDaily: 'Do meter readings ke baad roz ka istemal nazar aye ga.', emptyMonthly: 'Mahinon ka muqabla dekhne ke liye purane bills likhein.', emptyAppliances: 'Yeh dekhne ke liye appliances likhein.', emptyTrend: 'Yeh dekhne ke liye bills ki raqam likhein.',
  },
  meter: {
    title: 'Is cycle mein chale units', limit: (n) => `Aap ki limit: ${n}`, projected: (n) => `${n} tak ja rahe hain`, safe: 'Aap theek ja rahe hain', risk: 'Limit paar ho sakti hai', over: 'Limit paar ho chuki hai',
    safeDay: 'Roz itne units theek hain', nowDay: 'Aap ke roz ke units', daysLeft: 'Baqi din', partial: 'Kuch hissa andaza hai, kyun ke readings cycle ke beech mein shuru huin.',
    empty: 'Apna meter shuru karein', emptyNote: 'Aaj meter ka number likhein, aur kal dobara. Hum batayenge ke limit mein rehne ke liye roz kitne units chalayein.', addReading: 'Meter reading likhein', changeLimit: 'Limit badlein',
  },
  guard: {
    at: (units) => `${units} units par bill`, protected: 'Protected ghar', assumed: (n) => `Protected maana gaya: 6 mein se ${n} bills save`, unprotected: 'Unprotected ghar', highLoad: 'Unprotected: load 5 kW ya zyada',
    left: (n) => `200 se pehle ${n} units baqi`, crossed: 'Aap 200 units paar kar chuke hain', jump: (rs) => `200 ke baad sirf ek unit aur, bill ${rs} zyada.`, heading: (units, rs) => `Isi raftaar se: ${units} units, taqreeban ${rs}.`,
    recovery: (n) => `Dobara protected hone ke liye is mahine samet ${n} mahine 200 ya us se kam par khatam karein.`,
    noLoad: 'Fixed charges shamil nahi. Settings mein sanctioned load likhein.', load: (kw) => `${kw} kW load, February 2026 ke rates.`, excluded: 'Base andaza: GST, duty, fuel (FCA) aur quarterly (QTA) adjustment se asal bill badal sakta hai.',
    slabRow: 'Official slab rates se', averageRow: 'Pichlay bill ke average rate se', average: (rs) => `Pichlay bill ke average se: ${rs}`, beforeTax: 'Official slab rates, tax ke baghair',
    lose: 'Ghar 6 mahine ke liye protected rate bhi kho deta hai.', planned: (units, rs) => `Aap ke maane hue mashwaray ke saath: ${units} units, taqreeban ${rs}.`, onPlan: 'Plan ke mutabiq 200 se neeche', keepsUnder: '200 se neeche rakhta hai', cycleSaving: 'is cycle ke base bill mein kami', cut: (units, now, after) => `Yeh cycle taqreeban ${units} units par khatam hoga. Base bill ${now} se ${after}.`,
    planNote: 'Is cycle ke base bill mein kami, agar 200 se neeche khatam karein.',
    plan: (units) => `Aap ab bhi taqreeban ${units} units par ruk sakte hain.`, planShort: (units) => `Muft tabdeeliyon se taqreeban ${units} units, phir bhi 200 se zyada.`, planBill: (now, after) => `Base bill ${now} se ${after} ho jayega.`,
  },
  photo: {
    meter: 'Meter ki photo se parhein', bill: 'Bill ki photo se bharein', check: 'Photo se bhar diya. Save karne se pehle asal se milayein.', unreadable: 'Yeh saaf nahi parha gaya. Qareeb se, zyada roshni mein photo lein, ya khud likh dein.',
    odd: (value) => `Humne ${value} parha, jo pichli reading se mel nahi khata. Save karne se pehle theek karein. Laal rang ka aakhri number na likhein.`,
    meterPrivacy: 'Photo Google Gemini ko bheji jati hai. Bijli Buddy isay save nahi karta.', billPrivacy: 'Photo Google Gemini ko bheji jati hai, aur Google isay apni services behtar karne mein istemal kar sakta hai. Pehle naam, pata aur account number chhupa dein. Bijli Buddy photo save nahi karta.',
  },
  check: {
    title: 'Bill ki jaanch', compare: (when, billed, metered) => `${when}: bill mein ${billed} units, aap ki readings se taqreeban ${metered}.`, match: 'Dono milte hain.',
    gap: (units, rs) => `Bill ${units} units zyada hai${rs ? `, yani base charges mein taqreeban ${rs}` : ''}. Reading ki tareekhein dekhein, phir bijli company se poochein.`,
    crossed: (months) => `${months} mein 200 se zyada units.`, previousReading: (value) => `Bill par pichli reading: ${value}.`, printed: (status) => `Bill par likha hai: ${status}.`,
  },
  recovery: {
    title: 'Recovery id', note: 'Yeh id kisi mehfooz jagah rakhein. Is se aap ka ghar doosre phone par, ya browser saaf hone ke baad khulta hai. Jis ke paas yeh id ho woh aap ka data dekh aur badal sakta hai.', copy: 'Id copy karein', copied: 'Recovery id copy ho gayi.', show: 'Dikhayein', hide: 'Chhupayein',
    enter: 'Doosre phone ki id hai?', open: 'Woh ghar kholein', invalid: 'Yeh id poori nahi. Dobara copy karein.',
  },
  appliances: {
    title: 'Appliances', intro: 'Har cheez ke units aur kharcha dekhein.', add: 'Appliance shamil karein', editTitle: 'Appliance tabdeel karein', quick: 'Appliance chunein', name: 'Appliance ka naam', category: 'Qisam', watts: 'Wattage (W)', quantity: 'Tadaad', hours: 'Roz ke ghante', days: 'Mahine ke din', daysShort: 'din mahana',
    start: 'Aam taur par kab chalate hain', startHint: 'Is se peak hours ka hisaab hota hai.', peak: 'Roz ke peak ghante', peakHint: 'Khali chhorein to shuru hone ke waqt se hisaab hoga.', schedule: 'Waqt aur peak hours',
    wattNote: 'Default wattage andazay hain. Apni appliance ka label dekhein, kyun ke asal istemal model, umar aur mausam se badalta hai.', wattSource: 'Defaults K-Electric ki appliances ki list se', fridgeHint: 'Sirf woh ghante likhein jab motor chalti hai, aam taur par 8 se 12, poore 24 nahi.', acHint: 'AC beech mein rukta hai to poori wattage har waqt nahi leta. Agar aap ka AC aksar rukta hai to ghante kam likhein.',
    share: 'Hissa', cost: 'Mahana kharcha', usage: 'Istemal', empty: 'Abhi koi appliance nahi', emptyNote: 'Bari cheezon se shuru karein: AC, fridge, pankhay aur pani ki motor.', deleteTitle: (name) => `${name} delete karein?`, deleteNote: 'Is ke units aap ke andazay se nikal jayenge.', peakUse: (h) => `roz ${h} peak ghante`, assumedPeak: 'andaza', preview: (units) => `Yeh mahine ke taqreeban ${units} units leta hai.`,
  },
  scan: {
    button: 'Photo se shamil karein', title: 'Photo se appliances shamil karein', choose: 'Photo lein ya chunein', tip: 'Appliance ya us ka label dikhayein. Ek photo mein kai cheezein ho sakti hain.', reading: 'Appliances dhoondi ja rahi hain',
    check: 'Yeh check karein, aur roz ke asal ghante likhein.', fromLabel: 'Watts label se parhe', typical: 'Aam watts', none: 'Is photo mein koi appliance nahi mili. Qareeb se ya zyada roshni mein photo lein, ya khud likh dein.', failed: 'Yeh photo parhi nahi ja saki. Dobara koshish karein, ya khud likh dein.', badFile: 'Yeh file nahi khul saki. JPG ya PNG photo chunein.',
    another: 'Doosri photo', manual: 'Khud likhein', add: (n) => `${n} shamil karein`, added: (n) => `${n} appliance shamil ho gayi.`, preview: (units) => `Sab mila kar mahine ke taqreeban ${units} units.`,
    privacy: 'Appliance pehchan-ne ke liye photo Google Gemini ko bheji jati hai, aur Google isay apni services behtar karne mein istemal kar sakta hai. Bijli Buddy photo save nahi karta. Photo mein log ya kaghzaat na aane dein.',
  },
  bill: {
    title: 'Bill ka andaza', intro: 'Apne numbers se agle bill ka andaza lagayein.', disclaimer: 'Yeh andaza hai, K-Electric ya kisi company ka official bill nahi. GST, duty, fuel (FCA) aur quarterly (QTA) adjustment se asal raqam badal sakti hai.',
    calc: 'Bill ka hisaab', calcNote: 'Jo khana khali chhorein ge, us mein aap ka save kiya hua data lagega.', prevReading: 'Pichli meter reading', currReading: 'Abhi ki meter reading', daysBetween: 'Dono readings ke beech ke din', prevBill: 'Pichla bill (Rs)', prevUnits: 'Pichlay units', price: 'Fi unit rate (Rs)',
    result: 'Bill ka andaza', needPrice: 'Pichla bill aur us ke units likhein, ya fi unit rate likhein.', needUnits: 'Meter readings ya appliances likhein.', expected: 'Mumkin units', perUnit: 'Average rate fi unit', change: 'Pichlay mahine ke muqable mein', more: 'zyada', less: 'kam', perAppliance: 'Har cheez ka kharcha', daysHint: 'Units 30 din ke hisaab se dikhaye gaye hain.',
    history: 'Purane bills', historyNote: 'Teen ya zyada mahine likhein to trend ka andaza milta hai.', addBill: 'Bill shamil karein', emptyBills: 'Abhi koi bill save nahi.', perUnitShort: 'Fi unit', settings: 'Aap ke rates aur limit', settingsNote: 'Yeh values aap khud set karte hain. Official slab rates sirf 200 unit wale hisse mein lagte hain.', manual: 'Apna fi unit rate (Rs)', manualHint: 'Khali chhorein to aap ke pichlay bill ka average lagega.',
    limit: 'Mahine ki unit limit', limitHint: 'Bohat se ghar 200 ke andar rehna chahte hain, kyun ke is se upar har unit ka rate barh sakta hai. Apne bill par slab dekhein.', cycleDay: 'Billing cycle kis tareekh ko shuru hota hai', tou: 'Mere bill par Time of Use hai (peak aur off-peak units)', touNote: 'Yeh sirf tab on karein jab bill par peak aur off-peak units alag likhe hon.',
    peakRate: 'Peak rate (Rs)', offRate: 'Off-peak rate (Rs)', peakStart: 'Peak shuru', peakEnd: 'Peak khatam', effective: 'Rates kab se lagu hain', sourceNote: 'Yeh rates kahan se liye', sourcePlaceholder: 'Misaal: mera August ka bill', fill: (season) => `K-Electric ka waqt bharein, ${season}`, reported: 'Khabar ka zariya', checked: (date) => `${date} ko dekha gaya. Apne bill se milayein.`,
    source: { manual: 'aap ke apne rate', bill: 'aap ke pichlay bill', profile: 'aap ki shuru ki maloomat', entered_bill: 'aap ke likhe hue bill', tou: 'aap ke Time of Use rates', none: 'nahi likha' }, current: (rate, source) => `Rs ${rate} fi unit, ${source} se.`, noRate: 'Abhi koi rate nahi. Bill ya rate likhne ke baad kharcha nazar aye ga.',
  },
  save: {
    title: 'Bijli bachayein', intro: 'Aap ki apni appliances se nikale gaye mashwaray.', tabs: { suggestions: 'Mashwaray', simulator: 'Agar yun karein to?' }, total: 'Aap bacha sakte hain', totalNote: 'Sirf muft tabdeeliyan, har appliance ki ek. Nayi cheez khareedna is mein shamil nahi.', goal: (p) => `Hadaf: ${p}% kam istemal`,
    priority: { high: 'Bohat zaroori', medium: 'Darmiyana', low: 'Kam zaroori' }, kind: { habit: 'Muft', upgrade: 'Khareedna hoga', tip: 'Mashwara' }, problem: 'Humne kya dekha', why: 'Yeh kyun zaroori hai', adopt: 'Theek hai, yeh karte hain', bought: 'Yeh ho gaya', dismiss: 'Mere liye nahi', adopted: 'Ho gaya. Aap ki list update ho gayi.', noFigure: 'Bachat ka hisaab mumkin nahi',
    history: 'Aap ke faislay', undo: 'Wapas lein', restored: 'Wapas ho gaya. Appliance pehle jaisi ho gayi.', keptEdits: 'Hata diya. Aap ki nayi tabdeeliyan barqarar hain.', dismissed: 'Chhupaya', done: 'Ho gaya', empty: 'Abhi koi appliance nahi', emptyNote: 'Appliances likhein, hum aap ke liye bachat dhoondein ge.', allDone: 'Mazeed mashwaray nahi', allDoneNote: 'Aap ki list pehle se theek lag rahi hai. Ghante badlein to yahan update karein.',
  },
  sim: {
    pick: 'Appliance', now: 'Abhi', after: 'Tabdeeli ke baad', units: 'Units ki bachat', rupees: 'Aap ki bachat', more: 'Kharcha barh jaye ga', extraUnits: 'Zyada units', hours: 'Roz ke ghante', days: 'Mahine ke din', quantity: 'Tadaad', save: 'Yeh muqabla save karein', reset: 'Dobara shuru karein', saved: 'Save kiye hue muqable', none: 'Abhi kuch save nahi.', from: (a, b) => `${a} se ${b} ghante roz`, compare: 'Mahine ke units', note: 'Is se aap ki list tabdeel nahi hoti.',
  },
  usage: {
    title: 'Istemal aur andaza', intro: 'Apna meter dekhein aur aagay ka andaza lagayein.', tabs: { readings: 'Meter readings', forecast: 'Agla mahina', reports: 'Reports' }, addTitle: 'Meter reading likhein', reading: 'Meter ka number (kWh)', readingHint: 'Point se pehle wala number likhein.', addButton: 'Reading save karein', duplicate: 'Is tareekh ki reading pehle se hai.',
    tooLow: (v, d) => `${v} ya us se zyada hona chahiye (${d} ki reading).`, tooHigh: (v, d) => `${v} ya us se kam hona chahiye (${d} ki reading).`, future: 'Aane wali tareekh nahi likh sakte.', list: 'Aap ki readings', since: 'Pichli reading se units', empty: 'Abhi koi reading nahi', emptyNote: 'Aaj ka number likhein, phir kal dobara.', showAll: 'Sab dekhein',
    unusual: 'Ghair mamooli istemal', needMore: (have, need) => `Aap ka normal istemal samajhne ke liye readings ke ${need} waqfay chahiye. Abhi ${have} hain.`, noneFound: 'Pichlay hafte koi ghair mamooli din nahi tha.', how: 'Din tab nishan zad hota hai jab istemal aap ke average se kam az kam 25% zyada ho aur aam utaar charhao se bahar ho.',
    forecast: 'Agle mahine ka andaza', reliability: { high: 'Zyada bharosemand', medium: 'Darmiyana bharosa', low: 'Kam bharosemand', none: 'Data kam hai' }, range: (a, b) => `Aam taur par ${a} se ${b} units ke darmiyan`, howForecast: 'Yeh andaza kaise laga', noForecast: 'Abhi andaza nahi', history: 'Asal', predicted: 'Andaza', historyChart: 'Aap ke bills aur andaza',
    weekly: 'Haftawar', monthly: 'Mahana', period: 'Muddat', avgDay: 'Roz ka average', change: 'Farq', highest: 'Sab se zyada wala din', covered: (a, b) => `${b} mein se ${a} din`, noReport: 'Do meter readings ke baad reports nazar ayengi.', ranking: 'Appliances ki tarteeb', savingsTrend: 'Aap ki apnayi hui bachat', savingsNote: 'Mahine ke andazan units, jama kar ke', noSavings: 'Yeh chart shuru karne ke liye Bachat page par koi mashwara maanein.',
  },
  backup: {
    title: 'Load-shedding backup planner', intro: 'Dekhein aap ki battery kitni der chalegi.', battery: 'Aap ki battery', voltage: 'Voltage (V)', capacity: 'Capacity (Ah)', usable: 'Istemal ke qabil hissa (%)', efficiency: 'Inverter efficiency (%)', target: 'Kitne ghante chahiye', usableHint: 'Lead-acid ke liye taqreeban 50%, lithium ke liye 80 se 90%. Battery ka manual dekhein.',
    loads: 'Backup par kya chalega', loadsNote: 'Kisi cheez ka tick hata kar farq dekhein.', watts: 'Watts', qty: 'Tadaad', essential: 'Zaroori', addLoad: 'Cheez shamil karein', fromList: 'Meri appliances se lein', running: 'Shamil', result: 'Backup ka andaza', h: 'ghante', m: 'min', energy: 'Istemal ke qabil energy', load: 'Kul load', meets: (h) => `Aap ke ${h} ghanton ke liye kaafi hai`, short: (h) => `Aap ke ${h} ghanton ke liye kaafi nahi`,
    advice: (w, ah) => `Load ${w} W tak kam karein, ya taqreeban ${ah} Ah battery lagayein.`, essentialOnly: 'Sirf zaroori cheezein', removal: 'Kaun si cheez kitni power leti hai', removalNote: 'Band karne par itna waqt barhega', compare: 'Setups ka muqabla', compareNote: 'Upar chuni hui cheezon ke saath', thisSetup: 'Yeh setup', doubled: 'Dugni battery', lithium: 'Utni hi battery, 85% istemal',
    saveSetup: 'Yeh setup save karein', setupName: 'Setup ka naam', savedSetups: 'Save kiye hue setups', use: 'Istemal karein', defaultName: 'Ghar ka UPS', pickOne: 'Kam az kam ek cheez chunein.', formula: 'Energy = voltage × Ah × istemal ke qabil % × efficiency %. Waqt = energy ÷ load.',
    disclaimer: 'Yeh sirf andaza hai, wiring ya installation ka mashwara nahi. Asal waqt battery ki haalat, load, garmi aur doosri cheezon par hai. Wiring aur battery ke size ke liye mahir electrician se poochein.',
  },
  outages: {
    title: 'Load-shedding ka record', intro: 'Bijli jaane ka apna record rakhein.', note: 'Yeh sirf aap ki apni entries hain. Yeh live ya official schedule nahi.', add: 'Record shamil karein', area: 'Ilaqa', start: 'Bijli kab gayi', end: 'Bijli kab aayi', duration: 'Kitni der', overnight: 'Agle din aayi', sameTime: 'Dono waqt ek jaise nahi ho sakte.',
    empty: 'Abhi koi record nahi', emptyNote: 'Kuch record likhein, pata chalega kitna backup chahiye.', count: 'Kitni dafa gayi', totalTime: 'Kul waqt', longest: 'Sab se lambi', plan: 'Sab se lambi load-shedding ka backup dekhein',
  },
  assistant: {
    title: 'Bijli ka madadgar', intro: 'Bill, bachat ya battery ke baare mein poochein.', placeholder: 'Apna sawal likhein', send: 'Bhejein', hello: 'Bijli ke baare mein kuch bhi poochein. Main aap ke likhe hue data se jawab deta hoon.', thinking: 'Hisaab ho raha hai',
    questions: ['Mera bill kyun barh raha hai?', 'Sab se zyada bijli kaun si cheez leti hai?', 'Main 500 rupay kaise bachaun?', 'AC ka kharcha kaise kam karoon?', 'Meri battery kitni der chalegi?'],
    rules: 'Jawab aap ke data se hisaab kar ke diye jate hain.', gemini: 'Numbers aap ke data se nikalte hain. Google Gemini jawab ke alfaaz behtar karta hai, is liye sawal aur jawab Google ko bheje jate hain.', byGemini: 'Alfaaz Gemini ke',
  },
  settings: {
    title: 'Settings', profile: 'Aap ki maloomat', display: 'Display', light: 'Light', dark: 'Dark', data: 'Aap ka data', dataNote: 'Aap ka data is browser ki ek private id se jura hai. Browser ka data saaf ho jaye to isay kholne ke liye recovery id chahiye hogi.', erase: 'Mera sara data mitayein', eraseTitle: 'Sab kuch mita dein?', eraseNote: 'Appliances, bills, readings aur settings hamesha ke liye mit jayenge.', erased: 'Sara data mit gaya.', readOnlyDemo: 'Aap demo ghar badal rahe hain. Aap ka apna data mehfooz hai.',
  },
  categories: {
    ac: 'AC', inverter_ac: 'Inverter AC', refrigerator: 'Fridge', ceiling_fan: 'Chhat ka pankha', led_bulb: 'LED bulb', tube_light: 'Tube light', washing_machine: 'Washing machine', water_motor: 'Pani ki motor', iron: 'Istri', microwave: 'Microwave', television: 'TV', computer: 'Computer', other: 'Koi aur',
  },
}
