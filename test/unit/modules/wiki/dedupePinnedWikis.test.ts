import { firstValueFrom } from "rxjs";
import { dedupePinnedWikis } from "../../../../src/modules/wiki/dedupePinnedWikis";

function wiki(accountId: string, wikiId: string, extra: object = {}) {
  return { type: "wiki", account: { accountId }, wikiId, ...extra };
}

describe("dedupePinnedWikis", () => {
  test("removes the normal wiki when the same wiki is pinned", async () => {
    const items = new Map<string, any>([
      ["pinnedWikis|1", wiki("account", "w1", { pinned: true, pinnedInstance: true })],
      ["accounts|w1", wiki("account", "w1", { pinned: true })],
      ["accounts|w2", wiki("account", "w2")],
    ]);

    expect(await firstValueFrom(dedupePinnedWikis(items))).toEqual(new Set(["accounts|w1"]));
  });

  test("keeps wikis with the same id from a different account", async () => {
    const items = new Map<string, any>([
      ["pinnedWikis|1", wiki("account-a", "w1", { pinned: true, pinnedInstance: true })],
      ["accounts|w1", wiki("account-b", "w1")],
    ]);

    expect(await firstValueFrom(dedupePinnedWikis(items))).toEqual(new Set());
  });

  test("ignores items that are not wikis", async () => {
    const items = new Map<string, any>([
      ["pinnedWikis|1", wiki("account", "w1", { pinned: true, pinnedInstance: true })],
      ["accounts|account", { type: "account", account: { accountId: "account" }, wikiId: "w1" }],
    ]);

    expect(await firstValueFrom(dedupePinnedWikis(items))).toEqual(new Set());
  });
});
