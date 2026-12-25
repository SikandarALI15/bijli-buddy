export type Priority = 'high' | 'medium' | 'low'
export type Basis = 'meter' | 'appliances' | 'last_bill' | 'readings' | 'none'
export type PriceSource = 'manual' | 'bill' | 'profile' | 'none' | 'tou' | 'entered_bill'

export interface Profile {
  name: string | null
  city: string | null
  provider: string | null
  account_type: 'household' | 'business'
  people: number | null
  meter_type: string | null
  billing_type: 'normal' | 'tou'
  previous_units: number | null
  previous_bill_pkr: number | null
  sanctioned_load_kw: number | null
  savings_goal_percent: number
  onboarded: boolean
  is_demo: boolean
  as_of: string
}

export interface Price {
  rate: number | null
  source: PriceSource
  bill_month: string | null
  peak_rate: number | null
  offpeak_rate: number | null
}

export interface ApplianceInput {
  name: string
  category: string
  wattage: number
  quantity: number
  hours_per_day: number
  days_per_month: number
  start_time: string | null
  peak_hours_per_day: number | null
}

export interface Appliance extends ApplianceInput {
  id: number
  source: string
  monthly_kwh: number
  share_percent: number
  monthly_cost: number | null
  peak_hours_used: number | null
  peak_basis: 'entered' | 'schedule' | 'assumed_even' | null
}

export interface ScannedAppliance {
  category: string
  name: string
  wattage: number
  /** "label" was read in the photo, "typical" is the app's editable default. */
  wattage_source: 'label' | 'typical'
  quantity: number
  hours_per_day: number
  days_per_month: number
}

export interface Alternative {
  name: string
  watts: number
  price_pkr: number
  total_price: number
  shop: string
  url: string
  in_stock: boolean | null
  /** Read from the shop just now, not from the saved list. */
  live: boolean
  note: string
  new_kwh: number
  kwh_saved: number
  pkr_saved: number | null
  payback_months: number | null
}

export interface Alternatives {
  appliance_id: number
  products: Alternative[]
  reason: 'heating' | 'motor' | 'led' | 'not_found' | 'none_now' | 'size' | 'already_low' | null
  live: boolean
  checked_at: string | null
  checked_on: string
}

export interface ApplianceList {
  items: Appliance[]
  total_kwh: number
  total_cost: number | null
  price: Price
}

export interface Reference {
  appliances: {
    category: string
    name_en: string
    name_ur: string
    wattage: number
    hours_per_day: number
    days_per_month: number
    source: string
  }[]
  appliance_source_url: string
  time_of_use: {
    provider: string
    seasons: { months: number[]; label_en: string; label_ur: string; peak_start: string; peak_end: string }[]
    source: string
    source_url: string
    checked_on: string
  }
}

export interface UnitWatch {
  limit: number
  cycle_start: string
  cycle_end: string
  last_reading_date: string
  used_kwh: number
  is_partial: boolean
  days_elapsed: number
  days_remaining: number
  current_per_day: number
  safe_per_day: number | null
  projected_kwh: number
  status: 'safe' | 'risk' | 'over'
}

export interface SlabBill {
  units: number
  protected: boolean
  slab: string
  rate: number
  energy: number
  /** null when the sanctioned load is not known, and then not part of total */
  fixed: number | null
  total: number
}

export interface BillPhoto {
  month: string | null
  units: number | null
  amount_pkr: number | null
  previous_reading: number | null
  current_reading: number | null
  status: 'protected' | 'unprotected' | null
}

export interface BillCheck {
  check: {
    month: string
    billed: number
    metered: number
    days_covered: number
    days_in_cycle: number
    higher: boolean
    unit_gap: number
    rupee_gap: number | null
  } | null
  guard: Guard
}

export interface ActiveGuard {
  applies: true
  protected: boolean
  assumed: boolean
  high_load: boolean
  months_known: number
  crossed_months: string[]
  recovery_months: number
  load_kw: number | null
  used: number | null
  projected: number | null
  units_left: number | null
  safe_per_day: number | null
  days_remaining: number | null
  will_cross: boolean
  bill: SlabBill | null
  /** End of cycle if accepted changes are followed. null when none were accepted this cycle. */
  planned: number | null
  planned_bill: SlabBill | null
  /** The plan, or the pace when there is no plan, still ends over 200. */
  needs_cut: boolean
  at_200: SlabBill
  at_201: SlabBill
  jump: number
  source: string
  source_url: string
  effective: string
}

export type Guard = ActiveGuard | { applies: false; reason: 'tou' | 'business' | 'solar' }

/** One change, priced on this cycle's whole slab bill */
export interface GuardCut {
  units_after: number
  bill_now: number
  bill_after: number
  bill_saving: number
  keeps_under: boolean
}

export interface Message {
  tone: 'critical' | 'warning' | 'good' | 'info'
  text: string
  link: 'usage' | 'save' | 'appliances' | 'bill' | 'solar'
}

export interface Progress {
  goal_percent: number
  goal_kwh: number
  adopted_kwh: number
  adopted_pkr: number
  adopted_count: number
  percent: number
}

export interface DailyPoint {
  date: string
  label: string
  kwh: number
  measured: boolean
  unusual: boolean
}

export interface MonthlyPoint {
  month: string
  label: string
  kwh: number
  amount: number | null
  estimated: boolean
}

export interface Dashboard {
  as_of: string
  is_demo: boolean
  name: string | null
  estimate: { kwh: number | null; basis: Basis; cost: number | null; appliance_coverage_percent: number | null }
  price: Price
  previous: { month: string | null; kwh: number | null; amount: number | null; change_percent: number | null }
  expected_savings: { kwh: number; pkr: number | null; count: number }
  top_appliance: {
    name: string
    category: string
    monthly_kwh: number
    share_percent: number
    monthly_cost: number | null
  } | null
  progress: Progress
  unit_watch: UnitWatch | null
  has_solar: boolean
  guard: Guard
  messages: Message[]
  charts: {
    daily: DailyPoint[]
    monthly: MonthlyPoint[]
    appliances: { name: string; category: string; kwh: number; share_percent: number; cost: number | null }[]
  }
  counts: { appliances: number; readings: number; bills: number }
}

export interface Reading {
  id: number
  reading_date: string
  reading_kwh: number
  source: string
}

export interface Bill {
  id: number
  month: string
  units: number
  amount_pkr: number | null
  source: string
}

export interface TariffInput {
  unit_price_pkr: number | null
  tou_confirmed: boolean
  peak_rate_pkr: number | null
  offpeak_rate_pkr: number | null
  peak_start: string | null
  peak_end: string | null
  source_note: string | null
  effective_date: string | null
  unit_limit: number
  cycle_start_day: number
}

export type Tariff = TariffInput & { price: Price }

export interface BillEstimate {
  slab_bill: SlabBill | null
  average_cost_per_unit: number | null
  rate_source: PriceSource
  units_between_readings: number | null
  units_per_day: number | null
  expected_units: number | null
  units_basis: Basis
  estimated_bill: number | null
  previous_units: number | null
  previous_bill: number | null
  units_change: number | null
  cost_change: number | null
  appliances: { name: string; monthly_kwh: number; monthly_cost: number | null }[]
}

export interface Suggestion {
  key: string
  code: string
  kind: 'habit' | 'upgrade' | 'tip'
  appliance_id: number
  appliance_name: string
  title: string
  problem: string
  action: string
  why: string
  assumption: string | null
  priority: Priority
  kwh_saved: number | null
  pkr_saved: number | null
  guard: GuardCut | null
}

export interface Decision {
  id: number
  title: string
  appliance_name: string
  status: 'adopted' | 'dismissed'
  kwh_saved: number | null
  pkr_saved: number | null
  acted_on: string
}

export interface Recommendations {
  guard: Guard
  plan: (GuardCut & { titles: string[] }) | null
  items: Suggestion[]
  history: Decision[]
  expected_savings: { kwh: number; pkr: number | null; count: number }
  progress: Progress
  has_appliances: boolean
}

export interface Simulation {
  id?: number
  appliance_name: string
  current_hours: number
  new_hours: number
  current_kwh: number
  new_kwh: number
  kwh_saved: number
  pkr_saved: number | null
  current_cost?: number | null
  new_cost?: number | null
}

export interface Forecast {
  method: 'seasonal_regression' | 'linear_regression' | 'daily_projection' | 'moving_average' | 'none'
  label: string
  predicted_kwh: number | null
  estimated_cost: number | null
  low_kwh: number | null
  high_kwh: number | null
  r_squared: number | null
  reliability: 'high' | 'medium' | 'low' | 'none'
  months_used: number
  explanation: string[]
  history: { month: string; label: string; kwh: number }[]
  /** This month's running estimate, when there is no bill for it yet. */
  current: { label: string; kwh: number } | null
}

export interface Anomalies {
  enough_data: boolean
  intervals_available: number
  intervals_needed: number
  items: { date: string; kwh: number; text: string }[]
}

export interface Report {
  rows: {
    start: string
    end: string
    kwh: number
    days_covered: number
    days_in_period: number
    average_per_day: number
    highest_day: string
    highest_kwh: number
    estimated_cost: number | null
    change_percent: number | null
  }[]
  ranking: { name: string; monthly_kwh: number; share_percent: number; monthly_cost: number | null }[]
  savings_trend: { date: string; kwh: number; pkr: number }[]
}

export interface Load {
  name: string
  wattage: number
  quantity: number
  essential: boolean
}

export interface Battery {
  voltage: number
  capacity_ah: number
  usable_percent: number
  efficiency_percent: number
}

export interface BatteryConfig extends Battery {
  id: number
  name: string
  desired_hours: number | null
  loads: Load[]
  source: string
}

export interface BackupPlan {
  available_wh: number
  total_load_w: number
  essential_load_w: number
  backup_hours: number | null
  backup_hours_essential_only: number | null
  desired_hours: number | null
  meets_target: boolean | null
  max_load_for_target_w: number | null
  capacity_needed_ah: number | null
  loads: {
    name: string
    essential: boolean
    total_w: number
    share_percent: number
    hours_without: number | null
    extra_hours: number | null
  }[]
  comparisons: { name: string; available_wh: number; hours: number | null; hours_essential_only: number | null }[]
}

export interface Outage {
  id: number
  outage_date: string
  area: string
  start_time: string
  end_time: string
  duration_minutes: number
  source: string
}

export type SolarAgreement = 'none' | 'old' | 'new' | 'unknown'

export interface SolarResult {
  kind: 'none' | 'old' | 'new'
  billed_kwh: number
  credited_kwh: number
  rate: number
  credit: number
  /** Null for Time of Use, business and 5 kW or larger connections, which the slab rates do not cover. */
  energy: number | null
  net: number | null
  net_if_protected: number | null
}

export interface SolarMonth {
  id: number
  month: string
  imported_kwh: number
  exported_kwh: number
  generated_kwh: number | null
  credit_pkr: number | null
  priced: boolean
  results: SolarResult[]
  /** The same use bought entirely from the grid. Null without a generation reading. */
  without_solar: number | null
  saving: number | null
  solar_share_percent: number | null
  changes: string[]
  credit_check: 'match' | 'lower' | 'higher' | 'carried' | 'new_rate' | null
  used_kwh: number | null
  self_used_kwh: number | null
  self_used_percent: number | null
  panels: { expected_low: number; expected_high: number; low: boolean } | null
}

export interface SolarData {
  system: { agreement: SolarAgreement; size_kw: number | null; approved_kw: number | null; export_rate_pkr: number | null
    agreement_ends: string | null; last_cleaned: string | null; cost_pkr: number | null } | null
  published: { old_rate: number; new_rate: number; source: string; source_url: string; new_scheme_starts: string }
  months: SolarMonth[]
  daytime: { items: { name: string; kwh: number }[]; kwh: number; needs_time: number; saving: number | null; gain_per_unit: number | null } | null
  warnings: { tone: 'warning' | 'info'; text: string }[]
  care: {
    cleaning: { last_cleaned: string | null; days: number | null; every_days: number; due: boolean; loss_percent: number | null }
    agreement: { ends: string; days_left: number; soon: boolean } | null
  } | null
  battery: { name: string; needed_kwh: number; spare_per_day: number; fill_percent: number } | null
  payback: { months: number; total_saved: number; monthly_saving: number; cost: number | null; years: number | null } | null
}
