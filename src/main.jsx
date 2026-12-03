import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App.jsx';
import { MarketDisplayWindow } from './MarketCity.jsx';
import './styles.css';
import './marketCity.css';

const marketWindow = new URLSearchParams(window.location.search).get('view') === 'market';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {marketWindow ? <MarketDisplayWindow channelKey={window.location.hash.slice(1)} /> : <App />}
  </React.StrictMode>,
);
