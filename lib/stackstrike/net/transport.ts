/**
 * Where messages go. The host and the guests only know this, so the game can run over Supabase Realtime today
 * and over something else (a WebRTC link between browsers, say) without the session code changing.
 *
 * A topic is a named line inside one room. Everyone who has joined a topic hears what is sent to it, except the
 * one who sent it.
 */
export interface NetTransport {
  /** Joins these topics and resolves once all of them are live. Rejects if one cannot be joined. */
  join(topics: readonly string[]): Promise<void>;
  send(topic: string, message: unknown): void;
  /** Listens to a topic that has been joined. Returns the way to stop. */
  on(topic: string, handler: (message: unknown) => void): () => void;
  /** Called with false when the link drops and true when it is back. */
  onLink(handler: (up: boolean) => void): () => void;
  close(): void;
}
