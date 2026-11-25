import {
  emptyInboxMarkers,
  evaluateDone,
  observeConflicts,
  parseInboxMarkers,
  pruneInboxMarkers,
  setInboxMarker,
} from "../../../../src/modules/inbox/inboxMarkers";
import { compareInboxEntries } from "../../../../src/modules/inbox/inboxArrangement";
import { formatAge, type InboxEntry } from "../../../../src/modules/inbox/inboxEntry";

const key = "pullRequest/1";
const candidate = (time?: number) => ({
  key,
  activity: time === undefined ? undefined : { time, description: "Comment" },
});
const done = (hasConflict = false) => setInboxMarker(emptyInboxMarkers, { key, seen: 100, hasConflict }, "done", 1000);

describe("evaluateDone", () => {
  test("is active without a marker", () => {
    expect(evaluateDone(candidate(100), emptyInboxMarkers)).toEqual({ done: false });
  });

  test("stays done without newer activity, even if it was marked later than it happened", () => {
    expect(evaluateDone(candidate(100), done())).toEqual({ done: true, doneAt: 1000 });
  });

  test("is reactivated by activity that was not displayed, even if it is older than the click", () => {
    expect(evaluateDone(candidate(101), done())).toEqual({ done: false, backSince: 101 });
  });

  test("stays done while the activity is unknown", () => {
    expect(evaluateDone(candidate(), done()).done).toBe(true);
  });

  test("moving back makes it active", () => {
    const markers = setInboxMarker(done(), { key, seen: 100, hasConflict: false }, "active", 2000);
    expect(evaluateDone(candidate(100), markers)).toEqual({ done: false });
  });
});

describe("merge conflicts", () => {
  const conflict = new Map([[key, true]]);
  const noConflict = new Map([[key, false]]);

  test("a new conflict reactivates", () => {
    expect(evaluateDone(candidate(100), observeConflicts(done(), conflict, 5000))).toEqual({
      done: false,
      backSince: 5000,
    });
  });

  test("a known conflict does not reactivate, but another one after it was resolved does", () => {
    let markers = observeConflicts(done(true), conflict, 5000);
    expect(evaluateDone(candidate(100), markers).done).toBe(true);
    markers = observeConflicts(markers, noConflict, 6000);
    expect(evaluateDone(candidate(100), markers).done).toBe(true);
    markers = observeConflicts(markers, conflict, 7000);
    expect(evaluateDone(candidate(100), markers)).toEqual({ done: false, backSince: 7000 });
  });

  test("keeps the time a conflict was first seen, and unknown states change nothing", () => {
    const markers = observeConflicts(emptyInboxMarkers, conflict, 5000);
    expect(observeConflicts(markers, conflict, 6000)).toBe(markers);
    expect(observeConflicts(markers, new Map(), 6000)).toBe(markers);
  });
});

describe("pruneInboxMarkers", () => {
  test("removes obsolete entries of the source only", () => {
    const markers = {
      markers: { ...done().markers, "workItem/1": done().markers[key] },
      conflicts: { [key]: 1 },
    };
    expect(pruneInboxMarkers(markers, "pullRequest/", new Set())).toEqual({
      markers: { "workItem/1": done().markers[key] },
      conflicts: {},
    });
    expect(pruneInboxMarkers(markers, "pullRequest/", new Set([key]))).toBe(markers);
  });
});

describe("parseInboxMarkers", () => {
  test("restores stored markers and rejects invalid ones", () => {
    expect(parseInboxMarkers(undefined)).toBe(emptyInboxMarkers);
    expect(parseInboxMarkers(JSON.parse(JSON.stringify(done())))).toEqual(done());
    expect(() => parseInboxMarkers({ markers: 1 })).toThrow();
  });
});

describe("presentation", () => {
  test("sorts active entries by activity and done entries by when they were marked", () => {
    const entry = (sortTime: number, doneAt?: number) =>
      ({ sortTime, doneAt, done: doneAt !== undefined }) as InboxEntry;
    const compare = compareInboxEntries("newestActivity");
    expect([entry(1), entry(3), entry(2)].sort(compare).map((e) => e.sortTime)).toEqual([3, 2, 1]);
    expect([entry(3, 10), entry(1, 20)].sort(compare).map((e) => e.doneAt)).toEqual([20, 10]);
  });

  test.each([
    [0, "0m"],
    [59 * 60_000, "59m"],
    [2 * 3_600_000, "2h"],
    [3 * 86_400_000, "3d"],
    [800 * 86_400_000, "2y"],
  ])("formats an age of %d", (age, expected) => {
    expect(formatAge(1, 1 + age)).toBe(expected);
  });
});
