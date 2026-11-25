import { inject, injectable } from "inversify";
import { BehaviorSubject, Observable } from "rxjs";
import { AbstractStorageService } from "../../../common/storage/AbstractStorageService";
import { types } from "../../../generated/types";
import { emptyInboxMarkers, parseInboxMarkers, type InboxMarkers } from "../inboxMarkers";

const inboxDataName = "inbox";

/**
 * Stores what the user has done. This never changes anything in Azure DevOps.
 */
@injectable()
export class InboxMarkerService {
  #storageService: AbstractStorageService;
  #markersByAccount = new Map<string, BehaviorSubject<InboxMarkers>>();

  constructor(@inject(types.StorageService) storageService: AbstractStorageService) {
    this.#storageService = storageService;
  }

  markers(accountId: string): Observable<InboxMarkers> {
    return this.#subject(accountId);
  }

  async update(accountId: string, change: (markers: InboxMarkers) => InboxMarkers) {
    const subject = this.#subject(accountId);
    const markers = change(subject.value);
    if (markers === subject.value) {
      return;
    }
    subject.next(markers);
    await this.#storageService.updateAccountData(accountId, inboxDataName, markers);
  }

  #subject(accountId: string) {
    let subject = this.#markersByAccount.get(accountId);
    if (!subject) {
      subject = new BehaviorSubject(this.#load(accountId));
      this.#markersByAccount.set(accountId, subject);
    }
    return subject;
  }

  #load(accountId: string) {
    try {
      return parseInboxMarkers(this.#storageService.getAccountData(accountId, inboxDataName));
    } catch (error) {
      console.warn(`Ignoring invalid inbox data of account ${accountId}`, error);
      return emptyInboxMarkers;
    }
  }
}
