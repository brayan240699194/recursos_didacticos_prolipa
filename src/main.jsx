import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
// Fuentes empaquetadas localmente (offline). Montserrat (marca Prolipa) para títulos; Nunito, redondeada, para el texto.
import '@fontsource/montserrat/latin-700.css';
import '@fontsource/montserrat/latin-800.css';
import '@fontsource/montserrat/latin-900.css';
import '@fontsource/nunito/latin-400.css';
import '@fontsource/nunito/latin-600.css';
import '@fontsource/nunito/latin-700.css';
import '@fontsource/nunito/latin-800.css';
import '@fontsource/nunito/latin-900.css';
import './index.css';
import App from './app/App.jsx';
import { registrarServiceWorker } from './app/pwa.js';
import './app/instalar.js'; // escucha «instalar app» antes de montar React
import { aplicarTema } from './app/tema.js';

aplicarTema();

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

registrarServiceWorker();
