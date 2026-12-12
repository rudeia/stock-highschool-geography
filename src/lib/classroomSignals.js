import { seatClient } from './supabaseClient.js';

// Only empty wake-up hints travel through public channels. They are untrusted:
// never read a payload, never send a PIN/ticket, and always re-check via RPC.
const channels = new Map();
const topic = (room, team) => team ? `market-team-${room}-${team}` : `market-room-${room}`;

export function connectClassroom(room, team, wake) {
  const names = [topic(room)];
  if (team) names.push(topic(room, team));
  const links = names.map(name => {
    const link = { channel: seatClient.channel(name), ready: false };
    channels.set(name, link);
    if (wake) link.channel.on('broadcast', { event: 'refresh' }, () => wake());
    link.channel.subscribe(status => {
      if (channels.get(name) !== link) return;
      link.ready = status === 'SUBSCRIBED';
      if (link.ready) wake?.();
    });
    return link;
  });
  return {
    ready: () => links.every(link => link.ready),
    close: () => links.forEach((link, index) => {
      if (channels.get(names[index]) !== link) return;
      channels.delete(names[index]);
      void seatClient.removeChannel(link.channel).catch(() => {});
    }),
  };
}

export function notifyClassroom(room, team) {
  const link = channels.get(topic(room, team));
  if (link?.ready) {
    // Delivery is optional. A failed hint must never retry a successful order.
    void link.channel.send({ type: 'broadcast', event: 'refresh', payload: {} }).catch(() => {});
  }
}
