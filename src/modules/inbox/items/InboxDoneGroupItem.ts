export interface InboxDoneGroupItem {
  readonly type: "inboxDoneGroup";
  count: number;
  isEqual(other: InboxDoneGroupItem): boolean;
}

export function createInboxDoneGroupItem(count: number): InboxDoneGroupItem {
  return {
    type: "inboxDoneGroup",
    count,
    isEqual(other) {
      return this.count === other.count;
    },
  };
}
