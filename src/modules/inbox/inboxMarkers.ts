import { Type, type Static } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import type { InboxCandidate, InboxEntry } from "./inboxEntry";

const inboxMarkerSchema = Type.Object({
  /** "active" records that the user moved the entry back, so that it can take precedence over automatic rules. */
  state: Type.Union([Type.Literal("done"), Type.Literal("active")]),
  origin: Type.Literal("manual"),
  /** when the marker was set (local clock) */
  at: Type.Number(),
  /** the latest activity that was displayed when the marker was set (server clock) */
  seen: Type.Number(),
  /** whether there was a merge conflict when the marker was set, and it has not been resolved since */
  conflict: Type.Boolean(),
});

const inboxMarkersSchema = Type.Object({
  markers: Type.Record(Type.String(), inboxMarkerSchema),
  /** When merge conflicts were first noticed (local clock), since the server does not tell */
  conflicts: Type.Record(Type.String(), Type.Number()),
});

export type InboxMarker = Static<typeof inboxMarkerSchema>;
/** Immutable. All functions return the same instance if nothing changed. */
export type InboxMarkers = Static<typeof inboxMarkersSchema>;

export const emptyInboxMarkers: InboxMarkers = { markers: {}, conflicts: {} };

export function parseInboxMarkers(value: unknown): InboxMarkers {
  return value === undefined ? emptyInboxMarkers : Value.Parse(inboxMarkersSchema, value);
}

export function setInboxMarker(
  markers: InboxMarkers,
  entry: Pick<InboxEntry, "key" | "seen" | "hasConflict">,
  state: InboxMarker["state"],
  now: number,
): InboxMarkers {
  const marker: InboxMarker = { state, origin: "manual", at: now, seen: entry.seen, conflict: entry.hasConflict };
  return { ...markers, markers: { ...markers.markers, [entry.key]: marker } };
}

/**
 * @param conflicts whether there is a conflict, by key. Keys whose conflict state is unknown must be left out.
 */
export function observeConflicts(
  markers: InboxMarkers,
  conflicts: ReadonlyMap<string, boolean>,
  now: number,
): InboxMarkers {
  let result = markers;
  for (const [key, conflict] of conflicts) {
    if (conflict && result.conflicts[key] === undefined) {
      result = { ...result, conflicts: { ...result.conflicts, [key]: now } };
    } else if (!conflict) {
      if (result.conflicts[key] !== undefined) {
        const { [key]: _resolved, ...remaining } = result.conflicts;
        result = { ...result, conflicts: remaining };
      }
      const marker = result.markers[key];
      if (marker?.conflict) {
        result = { ...result, markers: { ...result.markers, [key]: { ...marker, conflict: false } } };
      }
    }
  }
  return result;
}

/**
 * Removes everything that starts with the prefix and is not in the list of existing keys.
 */
export function pruneInboxMarkers(
  markers: InboxMarkers,
  keyPrefix: string,
  existingKeys: ReadonlySet<string>,
): InboxMarkers {
  const isObsolete = (key: string) => key.startsWith(keyPrefix) && !existingKeys.has(key);
  if (![...Object.keys(markers.markers), ...Object.keys(markers.conflicts)].some(isObsolete)) {
    return markers;
  }
  const prune = <T>(record: Record<string, T>) =>
    Object.fromEntries(Object.entries(record).filter(([key]) => !isObsolete(key)));
  return { markers: prune(markers.markers), conflicts: prune(markers.conflicts) };
}

/**
 * Decides whether a candidate is done: it stays done until there is relevant activity the user has not seen,
 * or a new merge conflict.
 */
export function evaluateDone(
  candidate: Pick<InboxCandidate, "key" | "activity">,
  markers: InboxMarkers,
): { done: boolean; doneAt?: number; backSince?: number } {
  const marker = markers.markers[candidate.key];
  if (marker?.state !== "done") {
    return { done: false };
  }
  const conflictSince = markers.conflicts[candidate.key];
  const reactivations: number[] = [];
  if (candidate.activity && candidate.activity.time > marker.seen) {
    reactivations.push(candidate.activity.time);
  }
  if (conflictSince !== undefined && !marker.conflict) {
    reactivations.push(conflictSince);
  }
  return reactivations.length > 0
    ? { done: false, backSince: Math.max(...reactivations) }
    : { done: true, doneAt: marker.at };
}
