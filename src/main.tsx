import { StrictMode } from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import '@fontsource-variable/familjen-grotesk';
import '@fontsource-variable/hanken-grotesk';
import '@fontsource-variable/jetbrains-mono';
import './styles.css';
import './components/vault-demo.css';
import App from './App.tsx';
import { route } from './lib/route.ts';
import { loadBody } from './lib/work.ts';

await loadBody(route(location.pathname).study?.id);

const root = document.getElementById('root')!;
const app = <StrictMode><App pathname={location.pathname} /></StrictMode>;
if (root.firstElementChild) hydrateRoot(root, app);
else createRoot(root).render(app);
