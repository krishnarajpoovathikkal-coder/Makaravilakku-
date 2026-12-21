import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App';
import { AppProvider } from './context/app';
import { backend } from './data/backend';
import './index.css';

const root = createRoot(document.getElementById('root')!);
root.render(
  <StrictMode>
    {backend ? (
      <BrowserRouter><AppProvider><App /></AppProvider></BrowserRouter>
    ) : (
      <main style={{ padding: 24 }}>
        <h1>Setup ആവശ്യമാണ്</h1>
        <p>Firebase environment variables (VITE_FIREBASE_…) സജ്ജീകരിച്ച് വീണ്ടും build ചെയ്യുക. README.md കാണുക.</p>
      </main>
    )}
  </StrictMode>,
);

if ('serviceWorker' in navigator && import.meta.env.PROD) void navigator.serviceWorker.register('/sw.js');
