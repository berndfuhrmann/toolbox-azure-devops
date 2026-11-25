import { createException, Exception } from "../../../common/Exception";
import type { Account } from "../../core/account";

export interface InboxExceptionItem extends Exception {
  readonly type: "inboxException";
  accountId: string;
  organization: string;
  sourceLabel: string;
  isEqual(other: InboxExceptionItem): boolean;
}

export function createInboxExceptionItem(
  error: Error,
  account: Pick<Account, "accountId" | "organization">,
  sourceLabel: string,
): InboxExceptionItem {
  return {
    ...createException(error),
    type: "inboxException",
    accountId: account.accountId,
    organization: account.organization,
    sourceLabel,
    isEqual(other) {
      return (
        this.error.message === other.error.message &&
        this.accountId === other.accountId &&
        this.organization === other.organization &&
        this.sourceLabel === other.sourceLabel
      );
    },
  };
}
