import type { AutomationLane, AutomationParam, Project } from './types';

/** Wert einer Lane an Song-Position `t` (Steps): linear zwischen Punkten, Filter exponentiell (Hz). Vor dem ersten/nach dem letzten Punkt konstant. */
export function laneValueAt(lane: AutomationLane, t: number): number {
  const pts = lane.points;
  if (pts.length === 0) return lane.param === 'filter' ? 8000 : 1;
  if (t <= pts[0].t) return pts[0].v;
  const last = pts[pts.length - 1];
  if (t >= last.t) return last.v;
  let i = 0;
  while (pts[i + 1].t < t) i++;
  const a = pts[i], b = pts[i + 1];
  const k = b.t === a.t ? 1 : (t - a.t) / (b.t - a.t);
  return lane.param === 'filter' ? a.v * Math.pow(b.v / a.v, k) : a.v + (b.v - a.v) * k;
}

export const laneLabel = (l: AutomationLane, p: Pick<Project, 'tracks'>): string =>
  l.param === 'master' ? 'Master-Lautstärke' : `${p.tracks.find((t) => t.id === l.trackId)?.name ?? l.trackId} · ${l.param === 'filter' ? 'Filter (Hz)' : 'Lautstärke'}`;

export const newLaneId = (p: Pick<Project, 'automation'>): string => {
  let n = p.automation.length + 1;
  while (p.automation.some((l) => l.id === `lane${n}`)) n++;
  return `lane${n}`;
};

export const defaultPoint = (param: AutomationParam): number => (param === 'filter' ? 8000 : 1);

/** Filter-Sweep (Lowpass öffnet sich) über [from,to] Steps – klassischer Build-up. */
export function filterSweep(p: Project, trackId: string, from: number, to: number, lo = 300, hi = 16000): Project {
  const lane: AutomationLane = { id: newLaneId(p), param: 'filter', trackId, points: [{ t: from, v: lo }, { t: to, v: hi }] };
  return {
    ...p,
    tracks: p.tracks.map((t) => (t.id === trackId && t.mixer.filter.type === 'off' ? { ...t, mixer: { ...t.mixer, filter: { type: 'lp' as const, freq: 8000 } } } : t)),
    automation: [...p.automation, lane],
  };
}
