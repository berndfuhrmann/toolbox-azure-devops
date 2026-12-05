import { of } from "rxjs";
import { isPinnedInstance } from "../../common/items/PinnedItem";
import { getWikiItemKey, isWikiItem } from "./items/WikiItem";

export function dedupePinnedWikis(items: Map<string, any>) {
  const pinnedWikis = new Set(
    items
      .values()
      .filter((item) => isPinnedInstance(item) && isWikiItem(item))
      .map((item) => getWikiItemKey(item)),
  );
  const toRemove = new Set(
    items
      .entries()
      .filter(
        ([_key, value]) => isWikiItem(value) && !isPinnedInstance(value) && pinnedWikis.has(getWikiItemKey(value)),
      )
      .map(([key, _value]) => key),
  );
  return of(toRemove);
}
