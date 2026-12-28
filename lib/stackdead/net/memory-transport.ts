import type { NetTransport } from "./transport";

/** For tests. Counts messages sent and copies delivered, the way Realtime's limit does. */
interface MemoryHub {
  connect(): NetTransport;
  readonly events: number;
  readonly log: { topic: string; message: unknown }[];
  cut(connection: NetTransport): void;
  heal(connection: NetTransport): void;
}

export function createMemoryHub(): MemoryHub {
  interface Peer {
    transport: NetTransport;
    joined: Set<string>;
    handlers: Map<string, Set<(message: unknown, from: string) => void>>;
    cut: boolean;
    closed: boolean;
  }
  const peers: Peer[] = [];
  const hub = { events: 0, log: [] as { topic: string; message: unknown }[] };
  const peerOf = (transport: NetTransport) => peers.find((peer) => peer.transport === transport);

  return {
    get events() {
      return hub.events;
    },
    log: hub.log,
    connect() {
      const peer: Peer = { transport: null as unknown as NetTransport, joined: new Set(), handlers: new Map(), cut: false, closed: false };
      const id = `peer-${peers.length + 1}`;
      peer.transport = {
        id,
        async join(topics) {
          for (const topic of topics) peer.joined.add(topic);
        },
        send(topic, message) {
          if (peer.closed || peer.cut) return;
          hub.events += 1;
          // A message goes through JSON, as it would on the wire, so nobody shares an object with the sender.
          const copy: unknown = JSON.parse(JSON.stringify(message));
          hub.log.push({ topic, message: copy });
          for (const other of peers) {
            if (other === peer || other.closed || other.cut || !other.joined.has(topic)) continue;
            hub.events += 1;
            for (const handler of other.handlers.get(topic) ?? []) handler(JSON.parse(JSON.stringify(copy)), id);
          }
        },
        on(topic, handler) {
          const set = peer.handlers.get(topic) ?? new Set();
          set.add(handler);
          peer.handlers.set(topic, set);
          return () => set.delete(handler);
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
      if (peer) peer.cut = true;
    },
    heal(connection) {
      const peer = peerOf(connection);
      if (peer) peer.cut = false;
    },
  };
}
