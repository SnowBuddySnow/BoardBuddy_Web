import { addStayDays } from './stayDate';
import type { SeasonHouseMatrixView } from '../services/seasonHouseMatrix';
export function matrixChunks(from: string, to: string) {
  const chunks: { from: string; to: string }[] = [];
  for (let cursor = from; cursor <= to; cursor = addStayDays(cursor, 42)) chunks.push({ from: cursor, to: addStayDays(cursor, 41) < to ? addStayDays(cursor, 41) : to });
  return chunks;
}
/** A row/date can occur in several chunks; never duplicate it or lose its cells. */
export function mergeSeasonMatrices(parts: SeasonHouseMatrixView[]): SeasonHouseMatrixView {
  if (!parts.length) throw Error('No matrix chunks');
  const first = parts[0];
  const members = new Map<number, SeasonHouseMatrixView['members'][number]>();
  const guests = new Map<number, SeasonHouseMatrixView['guests'][number]>();
  const partners = new Map<string, NonNullable<SeasonHouseMatrixView['partnerMembers']>[number]>();
  const days = new Map<string, SeasonHouseMatrixView['days'][number]>();
  const events = new Map<number, SeasonHouseMatrixView['internalEvents'][number]>();
  for (const p of parts) {
    for (const row of p.members) members.set(row.membershipId, { ...row, cells: { ...members.get(row.membershipId)?.cells, ...row.cells } });
    for (const row of p.guests) guests.set(row.guestId, { ...row, cells: { ...guests.get(row.guestId)?.cells, ...row.cells } });
    for (const row of p.partnerMembers ?? []) {
      const key = `${row.crewId}:${row.accountId}`;
      partners.set(key, { ...row, cells: { ...partners.get(key)?.cells, ...row.cells } });
    }
    for (const d of p.days) days.set(d.date, d);
    for (const e of p.internalEvents) events.set(e.eventId, e);
  }
  return { ...first, from: parts.map(p => p.from).sort()[0], to: parts.map(p => p.to).sort()[parts.length - 1], days: [...days.values()].sort((a, b) => a.date.localeCompare(b.date)), partnerMembers: [...partners.values()].sort((a, b) => a.crewId - b.crewId || a.name.localeCompare(b.name, 'ko')), members: [...members.values()].sort((a, b) => a.name.localeCompare(b.name, 'ko')), guests: [...guests.values()].sort((a, b) => a.name.localeCompare(b.name, 'ko')), internalEvents: [...events.values()] };
}
