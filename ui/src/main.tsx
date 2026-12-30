import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { readHost } from './host';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App host={readHost()} />
  </StrictMode>,
);
