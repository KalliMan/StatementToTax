import { MANUAL_BROKER } from '../brokers/manual';
import type { BrokerEvent, Instrument } from '../core/events';
import type { Issue } from '../core/issues';
import type { SourcedInstrument, UserAnswers } from './types';

/**
 * Which rows of different files are the same security. A "node" is what one can be sure of: an ISIN, or (for a
 * broker whose own files give no ISIN for a ticker) that broker's ticker. Nodes with the same ticker are one
 * security only when the user says so; a manual entry without ISIN joins the only security of its ticker.
 * Crypto and the payers of interest take no part.
 */

/** A security, or a part of one, as the questions and the join block describe it. */
export interface SecurityRef {
  key: string; // a node key
  symbol: string;
  isin?: string;
  name?: string;
  brokers: string[];
}

export interface SecurityQuestion {
  id: string; // `${SYMBOL}|${node key}`
  reason: 'no-isin' | 'other-isin';
  subject: SecurityRef;
  targets: SecurityRef[]; // one per distinct security before it
  suggested?: string; // key of a target
}

export const SEPARATE = 'separate';

export interface ResolvedSecurities {
  events: BrokerEvent[];
  instruments: Instrument[];
  issues: Issue[];
  questions: SecurityQuestion[];
  unanswered: SecurityQuestion[];
  securities: SecurityRef[]; // what the join block offers
  joins: [SecurityRef, SecurityRef][]; // the user's joins that apply
}

type SecurityEvent = BrokerEvent & { instrument: Instrument };

interface Node {
  key: string;
  isin?: string;
  tickers: Set<string>;
  brokers: Set<string>;
  events: SecurityEvent[];
}

/** Rows without ISIN of a broker whose files give two or more ISINs for their ticker. */
interface Floating {
  broker: string;
  ticker: string;
  isins: string[];
  events: SecurityEvent[];
}

interface Security {
  nodes: Node[];
  symbol: string; // with a suffix when the ticker is shared
  isin?: string;
  shared: boolean;
}

const tickerOf = (i: Instrument): string => i.symbol.toUpperCase();
const isSecurity = (i: Instrument): boolean => i.kind !== 'crypto' && i.kind !== 'other';
const isSecurityEvent = (e: BrokerEvent): e is SecurityEvent =>
  e.instrument !== undefined && e.type !== 'INTEREST' && isSecurity(e.instrument);

function compare<T extends string | number>(a: T, b: T): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

/** Brokers in a fixed order, manual entry last. */
const compareBrokers = (a: string, b: string): number =>
  compare(Number(a === MANUAL_BROKER), Number(b === MANUAL_BROKER)) || compare(a, b);

/** The moment of an event; an unreadable time (the engine reports it) gives `otherwise`. */
function instant(e: BrokerEvent, otherwise: number): number {
  const time = Date.parse(e.time);
  return Number.isNaN(time) ? otherwise : time;
}

const firstTime = (n: Node): number => Math.min(...n.events.map((e) => instant(e, Infinity)));
const lastTime = (n: Node): number => Math.max(...n.events.map((e) => instant(e, -Infinity)));

/** ISIN nodes by their first event, then the broker nodes by broker, manual entry last. */
function compareNodes(a: Node, b: Node): number {
  if (a.isin !== undefined && b.isin !== undefined) {
    return compare(firstTime(a), firstTime(b)) || compare(a.isin, b.isin);
  }
  if (a.isin !== undefined || b.isin !== undefined) return a.isin !== undefined ? -1 : 1;
  const manual = (n: Node): number => Number(n.brokers.has(MANUAL_BROKER));
  return compare(manual(a), manual(b)) || compare(a.key, b.key);
}

/** The latest event: it decides the ticker. */
function latestEvent(events: SecurityEvent[]): SecurityEvent | undefined {
  return [...events].sort(
    (a, b) =>
      compare(instant(b, -Infinity), instant(a, -Infinity)) ||
      compare(b.instrument.isin ?? '', a.instrument.isin ?? '') ||
      compare(b.instrument.symbol, a.instrument.symbol) ||
      compare(a.source.broker, b.source.broker) ||
      compare(a.instrument.name ?? '', b.instrument.name ?? ''),
  )[0];
}

/** The ISIN of the node with the latest event. */
function latestIsin(nodes: Node[]): string | undefined {
  return nodes
    .filter((n) => n.isin !== undefined)
    .sort((a, b) => compare(lastTime(b), lastTime(a)) || compare(b.isin as string, a.isin as string))[0]
    ?.isin;
}

const brokerTicker = (broker: string, instrument: Instrument): string => `${broker}|${tickerOf(instrument)}`;

export function resolveSecurities(
  events: BrokerEvent[],
  instruments: SourcedInstrument[],
  answers: UserAnswers,
): ResolvedSecurities {
  // A fixed order, so that nothing depends on the order in which the files were added.
  const described = [...instruments].sort(
    (a, b) =>
      compare(tickerOf(a.instrument), tickerOf(b.instrument)) ||
      compareBrokers(a.broker, b.broker) ||
      compare(a.instrument.isin ?? '', b.instrument.isin ?? '') ||
      compare(a.instrument.name ?? '', b.instrument.name ?? '') ||
      compare(a.instrument.country ?? '', b.instrument.country ?? ''),
  );
  const securityEvents = events.filter(isSecurityEvent);

  // Within one broker a ticker is one security: its rows without ISIN take the ISIN that broker's files give.
  const brokerIsins = new Map<string, Set<string>>();
  const learnIsin = (broker: string, i: Instrument): void => {
    if (i.isin === undefined || !isSecurity(i)) return;
    const key = brokerTicker(broker, i);
    brokerIsins.set(key, (brokerIsins.get(key) ?? new Set()).add(i.isin));
  };
  for (const e of securityEvents) learnIsin(e.source.broker, e.instrument);
  for (const { broker, instrument } of described) learnIsin(broker, instrument);

  /** The node of a row, or null when its broker gives two ISINs for the ticker and the row has none. */
  const keyOf = (broker: string, i: Instrument): string | null => {
    if (i.isin !== undefined) return `isin:${i.isin}`;
    const isins = brokerIsins.get(brokerTicker(broker, i));
    if (isins === undefined) return `broker:${brokerTicker(broker, i)}`;
    return isins.size === 1 ? `isin:${[...isins][0]}` : null;
  };

  const nodes = new Map<string, Node>();
  const floating = new Map<string, Floating>();
  const nodeFor = (key: string): Node => {
    let node = nodes.get(key);
    if (!node) {
      node = { key, tickers: new Set(), brokers: new Set(), events: [] };
      if (key.startsWith('isin:')) node.isin = key.slice('isin:'.length);
      nodes.set(key, node);
    }
    return node;
  };
  for (const e of securityEvents) {
    const { broker } = e.source;
    const key = keyOf(broker, e.instrument);
    if (key === null) {
      const id = brokerTicker(broker, e.instrument);
      const group = floating.get(id) ?? {
        broker,
        ticker: tickerOf(e.instrument),
        isins: [...(brokerIsins.get(id) as Set<string>)].sort(),
        events: [],
      };
      group.events.push(e);
      floating.set(id, group);
      continue;
    }
    const node = nodeFor(key);
    node.events.push(e);
    node.tickers.add(tickerOf(e.instrument));
    node.brokers.add(broker);
  }
  // The ISINs such rows can belong to are nodes, also when no row with a date names them.
  for (const group of floating.values()) {
    for (const isin of group.isins) {
      const node = nodeFor(`isin:${isin}`);
      node.tickers.add(group.ticker);
      node.brokers.add(group.broker);
    }
  }
  const ordered = [...nodes.values()].sort(compareNodes);

  // Union-find over node keys.
  const parent = new Map<string, string>();
  const find = (key: string): string => {
    const up = parent.get(key);
    return up === undefined ? key : find(up);
  };
  const union = (a: string, b: string): void => {
    const [x, y] = [find(a), find(b)];
    if (x !== y) parent.set(y, x);
  };

  const refOf = (members: Node[], key: string, ticker?: string): SecurityRef => {
    const own = members
      .flatMap((n) => n.events)
      .filter((e) => ticker === undefined || tickerOf(e.instrument) === ticker);
    const latest = latestEvent(own);
    const symbol =
      latest?.instrument.symbol ??
      ticker ??
      ([...members.flatMap((n) => [...n.tickers])].sort()[0] as string);
    const isin = latestIsin(members);
    const keys = new Set(members.map((n) => n.key));
    const name =
      latest?.instrument.name ??
      described.find((d) => keys.has(keyOf(d.broker, d.instrument) ?? '') && d.instrument.name !== undefined)
        ?.instrument.name;
    return {
      key,
      symbol,
      ...(isin !== undefined ? { isin } : {}),
      ...(name !== undefined ? { name } : {}),
      brokers: [...new Set(members.flatMap((n) => [...n.brokers]))].sort(compareBrokers),
    };
  };

  // Every node after the first of its ticker: the same as a security before it, or a separate one.
  const questions: SecurityQuestion[] = [];
  const unanswered: SecurityQuestion[] = [];
  const tickers = [...new Set(ordered.flatMap((n) => [...n.tickers]))].sort();
  for (const ticker of tickers) {
    const own = ordered.filter((n) => n.tickers.has(ticker));
    for (let i = 1; i < own.length; i++) {
      const node = own[i] as Node;
      const earlier = own.slice(0, i);
      // The distinct securities before this node, each with its nodes of this ticker.
      const before = new Map<string, string[]>();
      for (const n of earlier) before.set(find(n.key), [...(before.get(find(n.key)) ?? []), n.key]);
      if (before.has(find(node.key))) continue; // settled by the answers for another ticker
      // The user typed the ticker of a manual entry: with one security of that ticker there is nothing to ask.
      if (node.key.startsWith(`broker:${MANUAL_BROKER}|`) && before.size === 1) {
        union((earlier[0] as Node).key, node.key);
        continue;
      }
      const id = `${ticker}|${node.key}`;
      const answer = answers.securities?.[id];
      const targets = [...before].map(([root, keys]) =>
        refOf(
          ordered.filter((n) => find(n.key) === root),
          answer !== undefined && keys.includes(answer) ? answer : (keys[0] as string),
        ),
      );
      const reason = node.isin === undefined ? 'no-isin' : 'other-isin';
      const question: SecurityQuestion = {
        id,
        reason,
        subject: refOf([node], node.key, ticker),
        targets,
        // A changed ISIN and two companies are both common, so two ISINs have no suggestion.
        ...(reason === 'no-isin' && targets.length === 1
          ? { suggested: (targets[0] as SecurityRef).key }
          : {}),
      };
      questions.push(question);
      const valid = answer === SEPARATE || earlier.some((n) => n.key === answer);
      if (!valid) {
        unanswered.push(question);
        break; // the later questions of this ticker depend on this one
      }
      if (answer !== SEPARATE) union(answer as string, node.key);
    }
  }

  // The user's joins (one company under two tickers).
  const answered = new Map(ordered.map((n) => [n.key, find(n.key)])); // the securities before the joins
  const partOf = (key: string): Node[] => ordered.filter((n) => answered.get(n.key) === answered.get(key));
  const joins: [SecurityRef, SecurityRef][] = [];
  for (const [a, b] of answers.sameSecurity ?? []) {
    if (!nodes.has(a) || !nodes.has(b) || answered.get(a) === answered.get(b)) continue;
    joins.push([refOf(partOf(a), a), refOf(partOf(b), b)]);
    union(a, b);
  }

  const classes = new Map<string, Node[]>();
  for (const n of ordered) classes.set(find(n.key), [...(classes.get(find(n.key)) ?? []), n]);

  const issues: Issue[] = [];
  const floatingRoot = new Map<string, string>(); // broker|TICKER -> the security of its rows without ISIN
  const groups = [...floating].sort(([a], [b]) => compare(a, b));
  for (const [id, group] of groups) {
    const roots = new Set(group.isins.map((isin) => find(`isin:${isin}`)));
    if (roots.size === 1) {
      floatingRoot.set(id, [...roots][0] as string);
    } else {
      const params = { symbol: group.ticker, isins: group.isins.join(', '), broker: group.broker };
      issues.push({ severity: 'blocking', code: 'instrument-conflict', params });
    }
  }

  // One ticker and one ISIN for each security; a ticker shared by several gets a suffix for each.
  const named = [...classes].map(([root, members]) => {
    const rows = [
      ...members.flatMap((n) => n.events),
      ...groups.filter(([id]) => floatingRoot.get(id) === root).flatMap(([, group]) => group.events),
    ];
    const symbol = latestEvent(rows)?.instrument.symbol ?? refOf(members, root).symbol;
    return { root, members, symbol, isin: latestIsin(members) };
  });
  const sharing = new Map<string, number>();
  for (const s of named) sharing.set(s.symbol.toUpperCase(), (sharing.get(s.symbol.toUpperCase()) ?? 0) + 1);
  const taken = new Set<string>();
  const byRoot = new Map<string, Security>();
  for (const { root, members, symbol, isin } of named) {
    const shared = (sharing.get(symbol.toUpperCase()) as number) > 1;
    let shown = symbol;
    if (shared) {
      const brokers = refOf(members, root).brokers.filter((b) => b !== MANUAL_BROKER);
      shown = `${symbol} (${isin ?? (brokers.sort().join(', ') || '2')})`;
      for (let n = 2; taken.has(shown.toUpperCase()); n++) shown = `${shown} ${n}`;
      taken.add(shown.toUpperCase());
    }
    byRoot.set(root, { nodes: members, symbol: shown, ...(isin !== undefined ? { isin } : {}), shared });
  }

  const securityOf = (broker: string, i: Instrument): Security | undefined => {
    const key = keyOf(broker, i);
    const root = key === null ? floatingRoot.get(brokerTicker(broker, i)) : nodes.has(key) ? find(key) : null;
    return root ? byRoot.get(root) : undefined;
  };
  /** Rows of a lone broker ticker pass through as they are. */
  const apply = (s: Security, broker: string, i: Instrument): Instrument => {
    if (s.nodes.length === 1 && !s.shared && !brokerIsins.has(brokerTicker(broker, i))) return i;
    return { ...i, symbol: s.symbol, ...(s.isin !== undefined ? { isin: s.isin } : {}) };
  };

  const securities = [...classes.values()]
    .map((members) => refOf(members, (members[0] as Node).key))
    .sort(
      (a, b) => compare(a.symbol, b.symbol) || compare(a.isin ?? '', b.isin ?? '') || compare(a.key, b.key),
    );

  return {
    events: events.map((e) => {
      if (!isSecurityEvent(e)) return e;
      const security = securityOf(e.source.broker, e.instrument);
      const instrument = security ? apply(security, e.source.broker, e.instrument) : e.instrument;
      return instrument === e.instrument ? e : { ...e, instrument };
    }),
    instruments: described.flatMap(({ broker, instrument }) => {
      if (!isSecurity(instrument)) return [instrument];
      // Information about a ticker under which nothing was traded must not describe another file's shares.
      const security = securityOf(broker, instrument);
      return security ? [apply(security, broker, instrument)] : [];
    }),
    issues,
    questions,
    unanswered,
    securities,
    joins,
  };
}
