import type { ILocationsApi } from "azure-devops-node-api/LocationsApi";
import { inject, injectable } from "inversify";
import {
  catchError,
  combineLatest,
  defer,
  distinctUntilChanged,
  filter,
  map,
  Observable,
  of,
  repeat,
  shareReplay,
  startWith,
  Subject,
  switchMap,
  tap,
} from "rxjs";
import { SettingsService } from "../../../common/SettingsService";
import { AbstractStorageService } from "../../../common/storage/AbstractStorageService";
import type { ApiService } from "../../../generated/ApiService";
import { types } from "../../../generated/types";
import { compareAccount, type Account } from "../../core/account";
import { AccountContextProvider } from "../../core/AccountContextProvider";
import { groupInboxItems, type InboxGroup } from "../inboxArrangement";
import { formatAge, inboxKeyPrefix, type InboxCandidate, type InboxEntry } from "../inboxEntry";
import { evaluateDone, pruneInboxMarkers, setInboxMarker, type InboxMarkers } from "../inboxMarkers";
import { createInboxExceptionItem, type InboxExceptionItem } from "../items/InboxExceptionItem";
import type { InboxItem } from "../items/InboxItem";
import type { InboxSource, InboxSourceContext, InboxSourceResult } from "../sources/InboxSource";
import { PullRequestInboxSource } from "../sources/PullRequestInboxSource";
import { WorkItemInboxSource } from "../sources/WorkItemInboxSource";
import { createLimiter } from "./createLimiter";
import { getApi } from "./getApi";
import { InboxMarkerService } from "./InboxMarkerService";

const maximumParallelRequests = 6;

export interface InboxState extends InboxGroup<InboxItem> {
  exceptions: InboxExceptionItem[];
  /** descriptions of what is not shown because of limits */
  truncations: string[];
  loading: boolean;
  hasAccounts: boolean;
}

type SourceState = { source: InboxSource } & (
  | { status: "loading" }
  | { status: "failed"; error: Error }
  | ({ status: "loaded" } & InboxSourceResult)
);

interface AccountState {
  account: Account;
  sources: SourceState[];
  markers: InboxMarkers;
  refreshObservables: Record<string, Subject<number>>;
}

interface AccountEntry {
  account: Account;
  sources: InboxSource[];
  refreshSubject: Subject<number>;
  refreshObservables: Record<string, Subject<number>>;
}

/**
 * Collects what needs the user's attention from all accounts. Loads only while somebody is subscribed.
 */
@injectable()
export class InboxService {
  #storageService: AbstractStorageService;
  #accountContextProvider: AccountContextProvider;
  #settingsService: SettingsService;
  #markerService: InboxMarkerService;
  #accounts = new Map<string, AccountEntry>();
  #userIds = new WeakMap<ILocationsApi, Promise<string>>();

  readonly state: Observable<InboxState>;

  constructor(
    @inject(types.StorageService) storageService: AbstractStorageService,
    @inject(types.AccountContextProvider) accountContextProvider: AccountContextProvider,
    @inject(types.SettingsService) settingsService: SettingsService,
    @inject(types.InboxMarkerService) markerService: InboxMarkerService,
  ) {
    this.#storageService = storageService;
    this.#accountContextProvider = accountContextProvider;
    this.#settingsService = settingsService;
    this.#markerService = markerService;
    this.state = this.#createState().pipe(shareReplay({ bufferSize: 1, refCount: true }));
  }

  refresh() {
    const now = Date.now();
    this.#accounts.forEach(({ refreshSubject }) => refreshSubject.next(now));
  }

  async markAsDone(entry: InboxEntry) {
    await this.#markerService.update(entry.accountId, (markers) => setInboxMarker(markers, entry, "done", Date.now()));
  }

  async moveBack(entry: InboxEntry) {
    await this.#markerService.update(entry.accountId, (markers) =>
      setInboxMarker(markers, entry, "active", Date.now()),
    );
  }

  #createState(): Observable<InboxState> {
    return this.#storageService.getAccounts().pipe(
      map((accounts) => [...accounts]),
      distinctUntilChanged(
        (a, b) =>
          a.length === b.length &&
          a.every((account, index) => account.accountId === b[index].accountId && compareAccount(account, b[index])),
      ),
      tap((accounts) => this.#removeAccountsExcept(accounts)),
      switchMap((accounts) =>
        accounts.length === 0 ? of([]) : combineLatest(accounts.map((account) => this.#accountState(account))),
      ),
      // keep the progress indicator of the view until there is something to show
      filter(
        (accountStates) =>
          accountStates.length === 0 ||
          accountStates.some(({ sources }) => sources.some(({ status }) => status !== "loading")),
      ),
      map((accountStates) => createInboxState(accountStates, Date.now())),
    );
  }

  #removeAccountsExcept(accounts: readonly Account[]) {
    const accountIds = new Set(accounts.map(({ accountId }) => accountId));
    for (const accountId of [...this.#accounts.keys()]) {
      if (!accountIds.has(accountId)) {
        this.#accounts.delete(accountId);
      }
    }
  }

  #accountState(account: Account): Observable<AccountState> {
    const { sources, refreshSubject, refreshObservables } = this.#accountEntry(account);
    const { accountId } = account;
    const apiService = this.#apiService(accountId);
    return combineLatest({
      sources: combineLatest(
        sources.map((source) =>
          // Load again when the connection changes, e.g. after signing in. The APIs are replaced one after the other,
          // so wait for all of them.
          combineLatest([apiService.locationsApi(), apiService.gitApi(), apiService.workItemTrackingApi()]).pipe(
            switchMap(() => this.#loadRepeatedly(source, accountId, refreshSubject)),
            startWith<SourceState>({ source, status: "loading" }),
          ),
        ),
      ),
      markers: this.#markerService.markers(accountId),
    }).pipe(map((state) => ({ ...state, account, refreshObservables })));
  }

  #loadRepeatedly(source: InboxSource, accountId: string, refresh: Observable<number>): Observable<SourceState> {
    const load = defer(() => source.load()).pipe(
      tap(({ candidates, truncated }) => {
        if (!truncated) {
          const keys = new Set(candidates.map(({ key }) => key));
          void this.#markerService.update(accountId, (markers) =>
            pruneInboxMarkers(markers, inboxKeyPrefix(source.type), keys),
          );
        }
      }),
      map((result): SourceState => ({ source, status: "loaded", ...result })),
      catchError((error) => of<SourceState>({ source, status: "failed", error })),
    );
    return combineLatest([this.#settingsService.autoRefreshInterval(), refresh.pipe(startWith(0))]).pipe(
      switchMap(([interval]) => load.pipe(repeat({ delay: interval }))),
    );
  }

  #accountEntry(account: Account): AccountEntry {
    const existingEntry = this.#accounts.get(account.accountId);
    if (existingEntry && compareAccount(existingEntry.account, account)) {
      return existingEntry;
    }
    const apiService = this.#apiService(account.accountId);
    const context: InboxSourceContext = {
      account,
      container: this.#accountContextProvider.getAccountContainer(account.accountId),
      apiService,
      limiter: createLimiter(maximumParallelRequests),
      userId: () => this.#userId(apiService),
      updateMarkers: (change) => void this.#markerService.update(account.accountId, change),
    };
    const refreshSubject = new Subject<number>();
    const entry: AccountEntry = {
      account,
      sources: [new WorkItemInboxSource(context), new PullRequestInboxSource(context)],
      refreshSubject,
      refreshObservables: { inbox: refreshSubject },
    };
    this.#accounts.set(account.accountId, entry);
    return entry;
  }

  #apiService(accountId: string) {
    return this.#accountContextProvider.getAccountContainer(accountId).get<ApiService>(types.ApiService);
  }

  async #userId(apiService: ApiService): Promise<string> {
    const locationsApi = await getApi(apiService.locationsApi());
    let userId = this.#userIds.get(locationsApi);
    if (!userId) {
      userId = loadUserId(locationsApi);
      this.#userIds.set(locationsApi, userId);
      // try again next time
      userId.catch(() => this.#userIds.delete(locationsApi));
    }
    return userId;
  }
}

async function loadUserId(locationsApi: ILocationsApi) {
  const userId = (await locationsApi.getConnectionData())?.authenticatedUser?.id;
  if (!userId) {
    throw new Error("Could not determine the signed-in user");
  }
  return userId;
}

function createInboxState(accountStates: readonly AccountState[], now: number): InboxState {
  const showOrganization = accountStates.length > 1;
  const items: InboxItem[] = [];
  const exceptions: InboxExceptionItem[] = [];
  const truncations: string[] = [];
  let loading = false;
  for (const { account, sources, markers, refreshObservables } of accountStates) {
    for (const state of sources) {
      switch (state.status) {
        case "loading":
          loading = true;
          break;
        case "failed":
          exceptions.push(createInboxExceptionItem(state.error, account, state.source.label));
          break;
        case "loaded":
          for (const candidate of state.candidates) {
            const entry = createInboxEntry(account, candidate, markers, showOrganization, now);
            items.push(candidate.createItem(entry, refreshObservables));
          }
          if (state.truncated) {
            truncations.push(`More items not shown: ${account.organization}, ${state.source.label}`);
          }
          break;
      }
    }
  }
  return { ...groupInboxItems(items), exceptions, truncations, loading, hasAccounts: accountStates.length > 0 };
}

export function createInboxEntry(
  account: Pick<Account, "accountId" | "organization">,
  candidate: InboxCandidate,
  markers: InboxMarkers,
  showOrganization: boolean,
  now: number,
): InboxEntry {
  const conflictSince = markers.conflicts[candidate.key];
  const seen = candidate.activity?.time ?? candidate.provisionalTime;
  const sortTime = Math.max(seen, conflictSince ?? 0);
  const { done, doneAt, backSince } = evaluateDone(candidate, markers);
  return {
    accountId: account.accountId,
    key: candidate.key,
    reasons: candidate.reasons,
    done,
    doneAt,
    backSince,
    activity: candidate.activity,
    seen,
    hasConflict: conflictSince !== undefined,
    sortTime,
    location: showOrganization ? `${account.organization}/${candidate.projectName}` : candidate.projectName,
    age: formatAge(sortTime, now),
  };
}
