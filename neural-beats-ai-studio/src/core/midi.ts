export interface MidiMsg { type: 'noteon' | 'noteoff' | 'cc'; channel: number; a: number; b: number }

/** Rohdaten einer MIDI-Nachricht parsen (Note-On mit Velocity 0 zählt als Note-Off). */
export function parseMidi(data: ArrayLike<number>): MidiMsg | null {
  if (data.length < 3) return null;
  const status = data[0] & 0xf0, channel = data[0] & 0x0f;
  const a = data[1] & 0x7f, b = data[2] & 0x7f;
  if (status === 0x90) return { type: b === 0 ? 'noteoff' : 'noteon', channel, a, b };
  if (status === 0x80) return { type: 'noteoff', channel, a, b };
  if (status === 0xb0) return { type: 'cc', channel, a, b };
  return null;
}

/** MPC/GM-Standard: Noten 36–51 → Pads 1–16. */
export const padForNote = (note: number): number => (note >= 36 && note <= 51 ? note - 36 : -1);
