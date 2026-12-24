import {
  AirVent, Droplets, Fan, LampCeiling, Lightbulb, Microwave, Monitor, Plug, Refrigerator, Shirt, Tv, WashingMachine,
  type LucideIcon,
} from 'lucide-react'

const ICONS: Record<string, LucideIcon> = {
  ac: AirVent, inverter_ac: AirVent, refrigerator: Refrigerator, ceiling_fan: Fan, led_bulb: Lightbulb,
  tube_light: LampCeiling, washing_machine: WashingMachine, water_motor: Droplets, iron: Shirt, microwave: Microwave,
  television: Tv, computer: Monitor,
}

export function ApplianceIcon({ category, size = 19 }: { category: string; size?: number }) {
  const Icon = ICONS[category] ?? Plug
  return (
    <span className="bg-brand-soft text-brand-ink grid size-10 shrink-0 place-items-center rounded-xl">
      <Icon size={size} aria-hidden />
    </span>
  )
}
