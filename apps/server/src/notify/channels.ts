import type { Channel, Locale, RenderedMessage, SendResult } from "./types";

// Each sender resolves its own recipient address (subscription, chat id). A recipient
// without one is `{ ok: false, retryable: false, reason: "not_linked" }`.
export interface ChannelSender {
  channel: Channel;
  send(msg: RenderedMessage, ctx: { recipientUserId: string; locale: Locale }): Promise<SendResult>;
}

const senders = new Map<Channel, ChannelSender>();

export function registerChannel(s: ChannelSender): () => void {
  senders.set(s.channel, s);
  return () => {
    if (senders.get(s.channel) === s) senders.delete(s.channel);
  };
}

export function getChannel(c: Channel): ChannelSender | undefined {
  return senders.get(c);
}
