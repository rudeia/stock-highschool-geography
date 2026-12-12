import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App.jsx';
import { ClassroomDisplayWindow } from './ClassroomDisplay.jsx';
import { MarketDisplayWindow } from './MarketCity.jsx';
import { studentEntry } from './lib/studentEntry.js';
import './styles.css';
import './marketCity.css';

// A new scan in an already-open QR tab can change only the fragment.
// Recreate all React state before opening a different class.
const classroomRoot = ReactDOM.createRoot(document.getElementById('root'));
let activePin = studentEntry(window.location).pin;
function renderClassroom() {
  const view = new URLSearchParams(window.location.search).get('view');
  const screen = view === 'market' ? <MarketDisplayWindow channelKey={window.location.hash.slice(1)} />
    : view === 'display' ? <ClassroomDisplayWindow /> : <App />;

  classroomRoot.render(
    <React.StrictMode key={activePin}>
      {screen}
    </React.StrictMode>,
  );
}

renderClassroom();
if (window.location.pathname === '/join.html') {
  window.addEventListener('hashchange', () => {
    const nextPin = studentEntry(window.location).pin;
    if (nextPin && nextPin !== activePin) {
      activePin = nextPin;
      renderClassroom();
    }
  });
}

// Cache the static teacher/projector document only. The student QR uses
// normal HTTP caching and does not install a service worker.
if (import.meta.env.PROD && window.location.pathname === '/' &&
    !studentEntry(window.location).fromQr && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('/classroom-shell.js').then(registration => {
    registration.active?.postMessage('start-classroom');
  }).catch(() => {
    // Storage may be disabled by a school browser. The web app works without it.
  });
}
