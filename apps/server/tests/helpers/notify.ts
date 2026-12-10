import type { Channel, RenderedMessage, SendResult } from "../../src/notify/types";
import type { ChannelSender } from "../../src/notify/channels";

export const T0 = new Date("2030-01-01T00:00:00.000Z");
export const at = (ms: number) => new Date(T0.getTime() + ms);

export function fakeChannel(channel: Channel, result: () => SendResult | Promise<SendResult> = () => ({ ok: true })) {
  const sent: { msg: RenderedMessage; to: string }[] = [];
  const sender: ChannelSender = {
    channel,
    async send(msg, ctx) {
      const r = await result();
      if (r.ok) sent.push({ msg, to: ctx.recipientUserId });
      return r;
    },
  };
  return { sender, sent };
}
