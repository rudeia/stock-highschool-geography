import { useEffect, useState } from 'react';

export const channelName = (key) => 'market-city-classroom:' + key;

export function useMarketProjection(snapshot) {
  const [connection, setConnection] = useState(null);
  useEffect(() => () => connection?.channel.close(), [connection]);

  useEffect(() => {
    if (!connection) return undefined;
    const { channel, popup } = connection;
    const publish = () => channel.postMessage({ type: 'market', snapshot });
    const reply = (event) => {
      if (event.data?.type === 'ready') publish();
    };
    channel.addEventListener('message', reply);
    publish();
    const timer = window.setInterval(() => {
      if (popup.closed) setConnection(null);
      else publish();
    }, 2000);
    return () => {
      window.clearInterval(timer);
      channel.removeEventListener('message', reply);
    };
  }, [connection, snapshot]);

  return function openMarket() {
    if (connection && !connection.popup.closed) {
      connection.popup.focus();
      return true;
    }
    if (!window.BroadcastChannel || !window.crypto?.randomUUID) return false;
    const key = window.crypto.randomUUID();
    const url = new URL(window.location.pathname, window.location.origin);
    url.searchParams.set('view', 'market');
    url.hash = key;
    const popup = window.open(url, '_blank');
    if (!popup) return false;
    popup.opener = null;
    setConnection({ channel: new BroadcastChannel(channelName(key)), popup });
    return true;
  };
}
