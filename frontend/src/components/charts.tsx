import { ChartColumn, Table2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import {
  Area, Bar, BarChart, CartesianGrid, Cell, ComposedChart, ErrorBar, Line, ReferenceLine, ResponsiveContainer,
  Tooltip, XAxis, YAxis,
} from 'recharts'
import { useApp } from '../context/AppContext'
import type { DailyPoint, Forecast, MonthlyPoint, Report, SolarMonth } from '../services/types'
import { day, month, n0, n1, pkr } from '../utils/format'
import { Card, IconButton, Table } from './ui'

const AXIS = { tick: { fill: 'var(--muted)', fontSize: 12 }, tickLine: false, axisLine: false } as const
const MARGIN = { top: 14, right: 8, bottom: 0, left: 0 }
const HOVER = { fill: 'var(--muted)', fillOpacity: 0.1 }
const compact = (value: number) => (value >= 10_000 ? `${n1(value / 1000)}K` : n0(value))
const short = (label: string) => label.replace(/ \d\d(\d\d)$/, ' $1')

function Tip({ active, payload, render }: { active?: boolean; payload?: readonly { payload?: unknown }[]; render: (row: never) => ReactNode }) {
  if (!active || !payload?.length) return null
  return <div className="border-line bg-surface text-ink rounded-lg border px-3 py-2 text-sm shadow-lg">{render(payload[0].payload as never)}</div>
}

function Legend({ items }: { items: { color: string; label: string; faded?: boolean; dashed?: boolean }[] }) {
  return (
    <ul className="text-muted mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs">
      {items.map(({ color, label, faded, dashed }) => (
        <li key={label} className="flex items-center gap-1.5">
          {dashed ? <span className="w-4 border-t-2 border-dashed" style={{ borderColor: color }} /> : <span className="size-2.5 rounded-sm" style={{ background: color, opacity: faded ? 0.45 : 1 }} />}
          {label}
        </li>
      ))}
    </ul>
  )
}

/** A chart with the same data available as a table. */
export function ChartCard({ title, note, empty, table, children, className }: {
  title: string
  note: string
  empty?: string | false
  table: { head: string[]; rows: ReactNode[][] }
  children: ReactNode
  className?: string
}) {
  const { t } = useApp()
  const [asTable, setAsTable] = useState(false)
  return (
    <Card title={title} note={note} className={className} action={!empty && (
      <IconButton icon={asTable ? ChartColumn : Table2} label={asTable ? t.common.chart : t.common.table} onClick={() => setAsTable(!asTable)} className="-mt-2 -mr-2" />
    )}>
      {empty ? <p className="text-muted grid min-h-44 place-items-center px-6 text-center text-sm">{empty}</p>
        : asTable ? <div className="max-h-72 overflow-y-auto"><Table {...table} numeric={table.head.map((_, i) => i).slice(1)} /></div> : children}
    </Card>
  )
}

function Frame({ label, children, height = 220 }: { label: string; children: ReactNode; height?: number }) {
  return (
    <div role="img" aria-label={label} style={{ height }}>
      <ResponsiveContainer width="100%" height="100%">{children as never}</ResponsiveContainer>
    </div>
  )
}

export function DailyChart({ data }: { data: DailyPoint[] }) {
  const { t } = useApp()
  const average = data.reduce((sum, row) => sum + row.kwh, 0) / (data.length || 1)
  const legend = [{ color: 'var(--muted)', label: `${t.dashboard.average} ${n1(average)}`, dashed: true }]
  if (data.some((row) => row.unusual)) legend.unshift({ color: 'var(--warn)', label: t.dashboard.unusual, dashed: false })
  return (
    <ChartCard title={t.dashboard.daily} note={t.dashboard.dailyNote} empty={!data.length && t.dashboard.emptyDaily}
      table={{ head: [t.common.date, t.common.unitsLabel], rows: data.map((row) => [day(row.date), `${n1(row.kwh)}${row.unusual ? ` (${t.dashboard.unusual})` : ''}`]).reverse() }}>
      <Frame label={t.dashboard.daily}>
        <BarChart data={data} margin={MARGIN}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="label" {...AXIS} minTickGap={28} />
          <YAxis {...AXIS} width={34} tickFormatter={compact} />
          <Tooltip cursor={HOVER} content={(props) => <Tip {...props} render={(row: DailyPoint) => (
            <><b>{n1(row.kwh)} {t.common.units}</b><br />{day(row.date)}{row.unusual && <><br />{t.dashboard.unusual}</>}{!row.measured && <><br />{t.dashboard.spread}</>}</>
          )} />} />
          <Bar dataKey="kwh" radius={[4, 4, 0, 0]} maxBarSize={24} animationDuration={500}>
            {data.map((row) => <Cell key={row.date} fill={row.unusual ? 'var(--warn)' : 'var(--brand)'} />)}
          </Bar>
          <ReferenceLine y={average} stroke="var(--muted)" strokeWidth={1.5} strokeDasharray="6 4" />
        </BarChart>
      </Frame>
      <Legend items={legend} />
    </ChartCard>
  )
}

export function MonthlyChart({ data }: { data: MonthlyPoint[] }) {
  const { t } = useApp()
  const legend = [{ color: 'var(--brand)', label: t.dashboard.billed }]
  return (
    <ChartCard title={t.dashboard.monthly} note={t.dashboard.monthlyNote} empty={!data.length && t.dashboard.emptyMonthly}
      table={{ head: [t.common.month, t.common.unitsLabel], rows: data.map((row) => [row.estimated ? `${row.label} (${t.common.estimate})` : row.label, n0(row.kwh)]).reverse() }}>
      <Frame label={t.dashboard.monthly}>
        <BarChart data={data} margin={MARGIN}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="label" {...AXIS} tickFormatter={short} minTickGap={12} />
          <YAxis {...AXIS} width={40} tickFormatter={compact} />
          <Tooltip cursor={HOVER} content={(props) => <Tip {...props} render={(row: MonthlyPoint) => <><b>{n0(row.kwh)} {t.common.units}</b><br />{row.label}{row.estimated && ` (${t.common.estimate})`}</>} />} />
          <Bar dataKey="kwh" radius={[4, 4, 0, 0]} maxBarSize={24} animationDuration={500}>
            {data.map((row) => <Cell key={row.month} fill="var(--brand)" fillOpacity={row.estimated ? 0.45 : 1} />)}
          </Bar>
        </BarChart>
      </Frame>
      <Legend items={data.some((row) => row.estimated) ? [...legend, { color: 'var(--brand)', label: t.dashboard.estimated, faded: true }] : legend} />
    </ChartCard>
  )
}

interface DotProps {
  cx?: number
  cy?: number
  payload?: { estimated?: boolean }
}

function EndDot(color: string) {
  // A hollow dot marks the estimated point.
  return ({ cx, cy, payload }: DotProps) => {
    if (cx === undefined || cy === undefined) return <g />
    return <circle cx={cx} cy={cy} r={payload?.estimated ? 5 : 4} fill={payload?.estimated ? 'var(--surface)' : color} stroke={payload?.estimated ? color : 'var(--surface)'} strokeWidth={2} />
  }
}

export function BillTrendChart({ data }: { data: MonthlyPoint[] }) {
  const { t } = useApp()
  const rows = data.filter((row) => row.amount !== null)
  return (
    <ChartCard title={t.dashboard.trend} note={t.dashboard.trendNote} empty={!rows.length && t.dashboard.emptyTrend}
      table={{ head: [t.common.month, t.common.amount], rows: rows.map((row) => [row.estimated ? `${row.label} (${t.common.estimate})` : row.label, n0(row.amount!)]).reverse() }}>
      <Frame label={t.dashboard.trend}>
        <ComposedChart data={rows} margin={MARGIN}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="label" {...AXIS} tickFormatter={short} minTickGap={12} padding={{ left: 12, right: 12 }} />
          <YAxis {...AXIS} width={44} tickFormatter={compact} />
          <Tooltip cursor={{ stroke: 'var(--line)' }} content={(props) => <Tip {...props} render={(row: MonthlyPoint) => <><b>{pkr(row.amount!)}</b><br />{row.label}{row.estimated && ` (${t.common.estimate})`}</>} />} />
          <Area type="monotone" dataKey="amount" stroke="var(--teal)" strokeWidth={2} fill="var(--teal)" fillOpacity={0.1} dot={EndDot('var(--teal)')} animationDuration={500} />
        </ComposedChart>
      </Frame>
    </ChartCard>
  )
}

/** Units a home used, split by where they came from. Months without a generation reading are left out. */
export function SolarMixChart({ data }: { data: SolarMonth[] }) {
  const { t } = useApp()
  const s = t.solar
  const rows = data.filter((row) => row.self_used_kwh !== null).slice(0, 12).reverse().map((row) => ({
    label: month(row.month), solar: row.self_used_kwh!, grid: row.imported_kwh, sold: row.exported_kwh,
  }))
  type Row = (typeof rows)[number]
  return (
    <ChartCard title={s.mix} note={s.mixNote} empty={!rows.length && s.mixEmpty}
      table={{ head: [t.common.month, s.ownSolar, s.fromGrid, s.toGrid], rows: rows.map((row) => [row.label, n0(row.solar), n0(row.grid), n0(row.sold)]).reverse() }}>
      <Frame label={s.mix}>
        <BarChart data={rows} margin={MARGIN}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="label" {...AXIS} tickFormatter={short} minTickGap={12} />
          <YAxis {...AXIS} width={40} tickFormatter={compact} />
          <Tooltip cursor={HOVER} content={(props) => <Tip {...props} render={(row: Row) => (
            <><b>{row.label}</b><br />{s.ownSolar}: {n0(row.solar)}<br />{s.fromGrid}: {n0(row.grid)}<br />{s.toGrid}: {n0(row.sold)}</>
          )} />} />
          <Bar dataKey="solar" stackId="used" fill="var(--teal)" stroke="var(--surface)" strokeWidth={2} maxBarSize={24} animationDuration={500} />
          <Bar dataKey="grid" stackId="used" fill="var(--brand)" stroke="var(--surface)" strokeWidth={2} radius={[4, 4, 0, 0]} maxBarSize={24} animationDuration={500} />
        </BarChart>
      </Frame>
      <Legend items={[{ color: 'var(--teal)', label: s.ownSolar }, { color: 'var(--brand)', label: s.fromGrid }]} />
    </ChartCard>
  )
}

export function SolarSavingChart({ data }: { data: SolarMonth[] }) {
  const { t } = useApp()
  const s = t.solar
  const rows = data.filter((row) => row.saving !== null).slice(0, 12).reverse().map((row) => ({
    label: month(row.month), saving: row.saving!, without: row.without_solar!, net: row.results[0].net!,
  }))
  type Row = (typeof rows)[number]
  return (
    <ChartCard title={s.savingChart} note={s.savingChartNote} empty={!rows.length && s.savingEmpty}
      table={{ head: [t.common.month, s.withoutSolar, s.withSolar, s.saved], rows: rows.map((row) => [row.label, n0(row.without), n0(row.net), n0(row.saving)]).reverse() }}>
      <Frame label={s.savingChart}>
        <BarChart data={rows} margin={MARGIN}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="label" {...AXIS} tickFormatter={short} minTickGap={12} />
          <YAxis {...AXIS} width={44} tickFormatter={compact} />
          <Tooltip cursor={HOVER} content={(props) => <Tip {...props} render={(row: Row) => (
            <><b>{s.saved}: {pkr(row.saving)}</b><br />{row.label}<br />{s.withoutSolar}: {pkr(row.without)}<br />{s.withSolar}: {pkr(row.net)}</>
          )} />} />
          <Bar dataKey="saving" fill="var(--teal)" radius={[4, 4, 0, 0]} maxBarSize={24} animationDuration={500} />
        </BarChart>
      </Frame>
    </ChartCard>
  )
}

export function BreakdownChart({ rows }: { rows: { name: string; kwh: number; share_percent: number; cost: number | null }[] }) {
  const { t } = useApp()
  const largest = Math.max(...rows.map((row) => row.kwh), 1)
  return (
    <ChartCard title={t.dashboard.breakdown} note={t.dashboard.breakdownNote} empty={!rows.length && t.dashboard.emptyAppliances}
      table={{ head: [t.common.name, t.common.unitsLabel, t.appliances.share, t.common.costLabel], rows: rows.map((row) => [row.name, n1(row.kwh), `${n1(row.share_percent)}%`, row.cost === null ? '–' : n0(row.cost)]) }}>
      <ul className="space-y-3">
        {rows.slice(0, 7).map((row) => (
          <li key={row.name} title={`${row.name}: ${n1(row.kwh)} ${t.common.units}${row.cost === null ? '' : `, ${pkr(row.cost)}`}`}>
            <div className="mb-1 flex justify-between gap-3 text-sm">
              <span className="truncate">{row.name}</span>
              <span className="text-muted shrink-0 tabular-nums">{n1(row.share_percent)}%</span>
            </div>
            <div className="bg-raised h-2.5 rounded-r">
              <div className="bg-brand h-full rounded-r transition-[width] duration-700" style={{ width: `${(row.kwh / largest) * 100}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </ChartCard>
  )
}

export function ForecastChart({ data }: { data: Forecast }) {
  const { t } = useApp()
  const predicted = data.predicted_kwh!
  interface Row {
    label: string
    actual: number | null
    dashed: number | null
    range: [number, number] | null
    note?: string
  }
  const past = data.history.slice(-16)
  const rows: Row[] = past.map((row, index) => ({ label: row.label, actual: row.kwh, dashed: index === past.length - 1 ? row.kwh : null, range: null }))
  if (data.current) rows.push({ label: data.current.label, actual: null, dashed: data.current.kwh, range: null, note: t.common.estimate })
  rows.push({
    label: data.label, actual: null, dashed: predicted, note: t.usage.predicted,
    range: data.low_kwh !== null ? [predicted - data.low_kwh, data.high_kwh! - predicted] : null,
  })
  const dots = rows.map((row) => ({ ...row, estimated: Boolean(row.note) }))
  return (
    <ChartCard title={t.usage.historyChart} note={t.common.unitsLabel}
      table={{ head: [t.common.month, t.common.unitsLabel], rows: rows.map((row) => [row.note ? `${row.label} (${row.note})` : row.label, n0(row.actual ?? row.dashed!)]).reverse() }}>
      <Frame label={t.usage.historyChart} height={260}>
        <ComposedChart data={dots} margin={MARGIN}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="label" {...AXIS} tickFormatter={short} minTickGap={12} padding={{ left: 12, right: 12 }} />
          <YAxis {...AXIS} width={40} tickFormatter={compact} />
          <Tooltip cursor={{ stroke: 'var(--line)' }} content={(props) => <Tip {...props} render={(row: Row) => <><b>{n0(row.actual ?? row.dashed!)} {t.common.units}</b><br />{row.label}{row.note && ` (${row.note})`}</>} />} />
          <Line dataKey="actual" type="monotone" stroke="var(--brand)" strokeWidth={2} dot={{ r: 4, fill: 'var(--brand)', stroke: 'var(--surface)', strokeWidth: 2 }} animationDuration={500} />
          <Line dataKey="dashed" stroke="var(--teal)" strokeWidth={2} strokeDasharray="6 4" dot={EndDot('var(--teal)')} animationDuration={500}>
            <ErrorBar dataKey="range" direction="y" stroke="var(--teal)" strokeWidth={2} width={8} />
          </Line>
        </ComposedChart>
      </Frame>
      <Legend items={[{ color: 'var(--brand)', label: t.usage.history }, { color: 'var(--teal)', label: data.current ? `${t.common.estimate} / ${t.usage.predicted}` : t.usage.predicted }]} />
    </ChartCard>
  )
}

export function SavingsTrendChart({ data }: { data: Report['savings_trend'] }) {
  const { t } = useApp()
  const rows = data.map((row) => ({ ...row, label: day(row.date, false) }))
  return (
    <ChartCard title={t.usage.savingsTrend} note={t.usage.savingsNote} empty={!rows.length && t.usage.noSavings}
      table={{ head: [t.common.date, t.common.unitsLabel, t.common.costLabel], rows: rows.map((row) => [day(row.date), n1(row.kwh), n0(row.pkr)]) }}>
      <Frame label={t.usage.savingsTrend}>
        <ComposedChart data={rows} margin={MARGIN}>
          <CartesianGrid vertical={false} stroke="var(--grid)" />
          <XAxis dataKey="label" {...AXIS} padding={{ left: 24, right: 24 }} />
          <YAxis {...AXIS} width={34} tickFormatter={compact} />
          <Tooltip cursor={{ stroke: 'var(--line)' }} content={(props) => <Tip {...props} render={(row: (typeof rows)[number]) => <><b>{n1(row.kwh)} {t.common.units}</b><br />{pkr(row.pkr)} {t.common.perMonth}<br />{day(row.date)}</>} />} />
          <Area type="stepAfter" dataKey="kwh" stroke="var(--teal)" strokeWidth={2} fill="var(--teal)" fillOpacity={0.1} dot={EndDot('var(--teal)')} animationDuration={500} />
        </ComposedChart>
      </Frame>
    </ChartCard>
  )
}
