import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './App';
import { getThemePreferences } from './theme/themeStore';
import './index.css';

// Initialize saved Light/Dark & Pastel palette synchronously
getThemePreferences();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
