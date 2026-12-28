import type { NetTransport, Wire } from "./transport";

/**
 * Room channels are public, so anyone with the code can send anything. Each device makes a key pair for the
 * room and signs what it sends; its public key is its id. A message that is unsigned, altered, replayed, or
 * meant for another room or topic is dropped.
 */

const KEY: EcKeyImportParams = { name: "ECDSA", namedCurve: "P-256" };
const SIGNATURE: EcdsaParams = { name: "ECDSA", hash: "SHA-256" };

interface Envelope {
  key: string;
  /** Counts up with every message a sender signs, so an old one cannot be played again. */
  n: number;
  /** JSON text, not an object: the server may reorder an object's keys, which would break the signature. */
  body: string;
  sig: string;
}

function toBase64(bytes: ArrayBuffer): string {
  return btoa(String.fromCharCode(...new Uint8Array(bytes)));
}

function fromBase64(text: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0));
}

function isEnvelope(raw: unknown): raw is Envelope {
  if (typeof raw !== "object" || raw === null) return false;
  const { key, n, body, sig } = raw as Record<string, unknown>;
  return typeof key === "string" && Number.isSafeInteger(n) && typeof body === "string" && typeof sig === "string";
}

export function signedTransport(wire: Wire, room: string): NetTransport {
  let id = "";
  let privateKey: CryptoKey | null = null;
  let sent = 0;
  let closed = false;
  /** Signing and checking take a moment, so each direction is a queue: messages keep their order. */
  let outgoing = Promise.resolve();
  let incoming = Promise.resolve();
  const senders = new Map<string, Promise<CryptoKey>>();
  const lastSeen = new Map<string, number>();

  const signedText = (topic: string, n: number, body: string) => new TextEncoder().encode(`${room}|${topic}|${n}|${body}`);

  async function makeKeys(): Promise<void> {
    if (privateKey) return;
    if (!globalThis.crypto?.subtle) throw new Error("Playing together needs a secure (https) page.");
    const pair = await crypto.subtle.generateKey(KEY, false, ["sign", "verify"]);
    id = toBase64(await crypto.subtle.exportKey("raw", pair.publicKey));
    privateKey = pair.privateKey;
  }

  function keyOf(sender: string): Promise<CryptoKey> {
    const known = senders.get(sender);
    if (known) return known;
    const key = crypto.subtle.importKey("raw", fromBase64(sender), KEY, false, ["verify"]);
    senders.set(sender, key);
    return key;
  }

  /** The message inside, or undefined if it is not what its sender signed. */
  async function open(topic: string, raw: unknown): Promise<{ message: unknown; from: string } | undefined> {
    if (!isEnvelope(raw)) return undefined;
    const { key, n, body, sig } = raw;
    const line = `${topic}|${key}`;
    if (n <= (lastSeen.get(line) ?? 0)) return undefined;
    if (!(await crypto.subtle.verify(SIGNATURE, await keyOf(key), fromBase64(sig), signedText(topic, n, body)))) return undefined;
    lastSeen.set(line, n);
    return { message: JSON.parse(body), from: key };
  }

  return {
    get id() {
      return id;
    },
    async join(topics) {
      await makeKeys();
      if (closed) throw new Error("Left the room");
      await wire.join(topics);
    },
    send(topic, message) {
      if (closed || !privateKey) return;
      const signer = privateKey;
      // Read now: the caller may change the object before its turn in the queue comes.
      const body = JSON.stringify(message);
      sent += 1;
      const n = sent;
      outgoing = outgoing
        .then(async () => {
          const sig = toBase64(await crypto.subtle.sign(SIGNATURE, signer, signedText(topic, n, body)));
          wire.send(topic, { key: id, n, body, sig } satisfies Envelope);
        })
        .catch((error: unknown) => console.warn("StackDead: could not send a party message", error));
    },
    on(topic, handler) {
      let listening = true;
      const off = wire.on(topic, (raw) => {
        incoming = incoming
          .then(async () => {
            // A malformed key, signature or body throws; it is dropped like any other bad message.
            const opened = await open(topic, raw).catch(() => undefined);
            if (opened && listening && !closed) handler(opened.message, opened.from);
          })
          .catch((error: unknown) => console.error("StackDead: a party message handler failed", error));
      });
      return () => {
        listening = false;
        off();
      };
    },
    close() {
      if (closed) return;
      closed = true;
      // The goodbye may still be waiting to be signed.
      void outgoing.then(() => wire.close());
    },
  };
}
