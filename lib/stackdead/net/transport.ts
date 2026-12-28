/** Raw delivery: everyone who has joined a topic hears what is sent to it, except the sender. Says nothing about who sent it. */
export interface Wire {
  /** Rejects if one cannot be joined. */
  join(topics: readonly string[]): Promise<void>;
  send(topic: string, message: unknown): void;
  on(topic: string, handler: (message: unknown) => void): () => void;
  close(): void;
}

/** Delivery that proves the sender: `from` is the `id` of whoever really sent the message. */
export interface NetTransport extends Wire {
  /** Set once `join` has resolved. */
  readonly id: string;
  on(topic: string, handler: (message: unknown, from: string) => void): () => void;
}
