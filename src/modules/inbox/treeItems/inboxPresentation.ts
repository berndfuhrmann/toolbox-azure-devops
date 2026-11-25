import { MarkdownString } from "vscode";
import type { InboxEntry } from "../inboxEntry";

export const inboxActiveTag = "inbox.active";
export const inboxDoneTag = "inbox.done";

export function getInboxDescription(inbox: InboxEntry) {
  return `${inbox.location} · ${inbox.age}`;
}

export function getInboxTooltip(tooltip: string | MarkdownString | undefined, inbox: InboxEntry) {
  const result = new MarkdownString();
  if (typeof tooltip === "string") {
    result.appendText(tooltip);
  } else if (tooltip) {
    result.appendMarkdown(tooltip.value);
  }
  const addLine = (line: string) => {
    result.appendMarkdown("\n\n");
    result.appendText(line);
  };
  addLine(inbox.reasons.join(", "));
  if (inbox.activity) {
    addLine(`${inbox.activity.description}, ${new Date(inbox.activity.time).toLocaleString()}`);
  }
  if (inbox.hasConflict) {
    addLine("Merge conflict");
  }
  if (inbox.backSince !== undefined) {
    addLine(`Back since ${new Date(inbox.backSince).toLocaleString()}`);
  }
  return result;
}
