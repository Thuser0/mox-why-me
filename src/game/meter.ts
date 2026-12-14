import type { MeterBand } from './types';

export const METER_BEFORE_BOSS = 99;

export function bumpMeter(current: number, delta: number): number {
  const next = current + Math.max(0, delta);
  return Math.min(METER_BEFORE_BOSS, Math.max(0, next));
}

export function meterLabel(value: number, bands: readonly MeterBand[]): string {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const band = bands.find((item) => clamped >= item.from && clamped <= item.to);
  return band?.label ?? bands[0]?.label ?? '';
}

export function visibleMeter(value: number, projectAlive: boolean, bands: readonly MeterBand[]): { value: number; label: string } {
  if (projectAlive) return { value, label: 'Проект жив' };
  return { value, label: meterLabel(value, bands) };
}
