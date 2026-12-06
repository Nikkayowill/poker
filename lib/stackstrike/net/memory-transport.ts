import type { NetTransport } from "./transport";

/**
 * A room that lives in memory, for tests and for a single browser tab trying things out. It counts every
 * message it sends and every copy it delivers, the way Realtime's limit does.
 */
export interface MemoryHub {
  connect(): NetTransport;
  /** Messages sent plus copies delivered. */
  readonly events: number;
  /** Every message that was sent, in order. */
  readonly log: { topic: string; message: unknown }[];
  /** Messages that were sent to a topic nobody had joined are dropped, like a real channel's. */
  readonly dropped: number;
  /** Stops delivering anything to or from the connection until `heal`. */
  cut(connection: NetTransport): void;
  heal(connection: NetTransport): void;
}

export function createMemoryHub(): MemoryHub {
  interface Peer {
    transport: NetTransport;
    joined: Set<string>;
    handlers: Map<string, Set<(message: unknown) => void>>;
    links: Set<(up: boolean) => void>;
    cut: boolean;
    closed: boolean;
  }
  const peers: Peer[] = [];
  const hub = { events: 0, dropped: 0, log: [] as { topic: string; message: unknown }[] };
  const peerOf = (transport: NetTransport) => peers.find((peer) => peer.transport === transport);

  return {
    get events() {
      return hub.events;
    },
    get dropped() {
      return hub.dropped;
    },
    log: hub.log,
    connect() {
      const peer: Peer = { transport: null as unknown as NetTransport, joined: new Set(), handlers: new Map(), links: new Set(), cut: false, closed: false };
      peer.transport = {
        async join(topics) {
          for (const topic of topics) peer.joined.add(topic);
        },
        send(topic, message) {
          if (peer.closed || peer.cut) return;
          hub.events += 1;
          // A message goes through JSON, as it would on the wire, so nobody shares an object with the sender.
          const copy: unknown = JSON.parse(JSON.stringify(message));
          hub.log.push({ topic, message: copy });
          let heard = 0;
          for (const other of peers) {
            if (other === peer || other.closed || other.cut || !other.joined.has(topic)) continue;
            heard += 1;
            hub.events += 1;
            for (const handler of other.handlers.get(topic) ?? []) handler(JSON.parse(JSON.stringify(copy)));
          }
          if (heard === 0) hub.dropped += 1;
        },
        on(topic, handler) {
          const set = peer.handlers.get(topic) ?? new Set();
          set.add(handler);
          peer.handlers.set(topic, set);
          return () => set.delete(handler);
        },
        onLink(handler) {
          peer.links.add(handler);
          return () => peer.links.delete(handler);
        },
        close() {
          peer.closed = true;
        },
      };
      peers.push(peer);
      return peer.transport;
    },
    cut(connection) {
      const peer = peerOf(connection);
      if (!peer) return;
      peer.cut = true;
      for (const link of peer.links) link(false);
    },
    heal(connection) {
      const peer = peerOf(connection);
      if (!peer) return;
      peer.cut = false;
      for (const link of peer.links) link(true);
    },
  };
}
