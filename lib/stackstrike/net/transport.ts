/** Everyone who has joined a topic hears what is sent to it, except the sender. */
export interface NetTransport {
  /** Rejects if one cannot be joined. */
  join(topics: readonly string[]): Promise<void>;
  send(topic: string, message: unknown): void;
  on(topic: string, handler: (message: unknown) => void): () => void;
  onLink(handler: (up: boolean) => void): () => void;
  close(): void;
}
