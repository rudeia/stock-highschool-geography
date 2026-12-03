import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App.jsx';
import { ClassroomDisplayWindow } from './ClassroomDisplay.jsx';
import { MarketDisplayWindow } from './MarketCity.jsx';
import './styles.css';
import './marketCity.css';

const view = new URLSearchParams(window.location.search).get('view');
const screen = view === 'market' ? <MarketDisplayWindow channelKey={window.location.hash.slice(1)} />
  : view === 'display' ? <ClassroomDisplayWindow /> : <App />;

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    {screen}
  </React.StrictMode>,
);
