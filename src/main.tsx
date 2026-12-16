import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Las fuentes van en el <head> de index.html. No se vuelven a insertar aquí.

// Solo en desarrollo: sesión simulada para pruebas locales (?mocksession=1). No existe en el build de producción.
if (import.meta.env.DEV && new URLSearchParams(location.search).has('mocksession')) {
  const exp = Math.floor(Date.now() / 1000) + 3600;
  localStorage.setItem('sb-placeholder-auth-token', JSON.stringify({ access_token: 'mock', refresh_token: 'mock', token_type: 'bearer', expires_in: 3600, expires_at: exp, user: { id: '1', aud: 'authenticated', role: 'authenticated', email: 'demo@wowsmart.pe', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() } }));
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
