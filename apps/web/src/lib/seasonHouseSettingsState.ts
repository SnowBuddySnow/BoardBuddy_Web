import type { ConnectedCrewView, SeasonHouseDetailView } from '../services/seasonHouse';

export type CrewDraft = Pick<ConnectedCrewView, 'badgeColor' | 'teachingEnabled' | 'guestEnabled' | 'guestApprovalMode'> & {
  guaranteedCapacity: string;
  displayLabel: string;
  guestPerNightFeeKrw: string | null;
  paygPerNightFeeKrw: string | null;
};
export type CrewDrafts = Record<number, CrewDraft>;
interface Draft<T> { base: T; value: T; version: number }
export interface HouseEditor {
  house: SeasonHouseDetailView;
  name: Draft<string>;
  crews: Record<number, Draft<CrewDraft>>;
}
export interface SelfWrite { fromVersion: number; toVersion: number; reset?: 'name' | number }
export interface PolicyVersionAdvance { fromVersion: number; toVersion: number }
const crewDraft = (c: ConnectedCrewView): CrewDraft => ({
  guaranteedCapacity: String(c.guaranteedCapacity),
  displayLabel: c.displayLabel ?? '',
  badgeColor: c.badgeColor,
  teachingEnabled: c.teachingEnabled,
  guestEnabled: c.guestEnabled,
  guestApprovalMode: c.guestApprovalMode,
  guestPerNightFeeKrw: c.guestPerNightFeeKrw == null ? null : String(c.guestPerNightFeeKrw),
  paygPerNightFeeKrw: c.paygPerNightFeeKrw == null ? null : String(c.paygPerNightFeeKrw),
});
const draft = <T>(value: T, version: number): Draft<T> => ({ base: value, value, version });
export const draftDirty = <T>(d: Draft<T>): boolean => JSON.stringify(d.base) !== JSON.stringify(d.value);
export const editorDirty = (editor: HouseEditor | null): boolean => Boolean(editor && (draftDirty(editor.name) || Object.values(editor.crews).some(draftDirty)));
export const crewDraftValues = (editor: HouseEditor | null): CrewDrafts => Object.fromEntries(Object.entries(editor?.crews ?? {}).map(([id, entry]) => [id, entry.value]));

/** Dirty drafts keep the version of their base. A newer GET never grants them a newer CAS token. */
export function mergeHouseEditor(old: HouseEditor | null, house: SeasonHouseDetailView, selfWrite?: SelfWrite, reset = false): HouseEditor {
  if (old?.house.seasonHouseId !== house.seasonHouseId) old = null;
  if (old && house.version < old.house.version) return old;
  const acknowledged = selfWrite && selfWrite.toVersion === selfWrite.fromVersion + 1 && house.version === selfWrite.toVersion;
  const merge = <T>(previous: Draft<T> | undefined, value: T, resetTarget: boolean): Draft<T> => {
    if (!previous || reset || resetTarget || !draftDirty(previous)) return draft(value, house.version);
    // Only this acknowledged self-write is known to have left an unrelated draft unchanged.
    return acknowledged && previous.version === selfWrite.fromVersion ? { ...previous, version: house.version } : previous;
  };
  return {
    house,
    name: merge(old?.name, house.name, selfWrite?.reset === 'name'),
    crews: Object.fromEntries(house.crews.map(c => [c.crewId, merge(old?.crews[c.crewId], crewDraft(c), selfWrite?.reset === c.crewId)])),
  };
}
