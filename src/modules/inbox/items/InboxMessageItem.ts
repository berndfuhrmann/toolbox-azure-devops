export interface InboxMessageItem {
  readonly type: "inboxMessage";
  message: string;
  isEqual(other: InboxMessageItem): boolean;
}

export function createInboxMessageItem(message: string): InboxMessageItem {
  return {
    type: "inboxMessage",
    message,
    isEqual(other) {
      return this.message === other.message;
    },
  };
}
