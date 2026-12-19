import { StrictMode, Suspense, lazy } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import './index.css';

const params =
  typeof window !== 'undefined'
    ? new URLSearchParams(window.location.search)
    : new URLSearchParams();
const isRepro = import.meta.env.DEV && params.get('repro') === 'physics';
const reproMode = params.get('mode') || 'root';
const strictOn = params.get('strict') !== '0';

const PhysicsRepro = isRepro
  ? lazy(() => import('./dev/PhysicsRepro.jsx'))
  : null;

const rootEl = isRepro ? (
  <Suspense fallback={null}>
    <PhysicsRepro mode={reproMode} />
  </Suspense>
) : (
  <App />
);

createRoot(document.getElementById('root')).render(
  strictOn ? <StrictMode>{rootEl}</StrictMode> : rootEl
);
