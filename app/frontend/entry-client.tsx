import { hydrateRoot } from 'react-dom/client';
import '../../core/frontend/styles/base.css';
import '../../core/frontend/styles/theme.css';
import type { State } from './App';
import Router from './Router';

const state: State = JSON.parse(document.getElementById('state')!.textContent!);
hydrateRoot(document.getElementById('root')!, <Router initial={state} />);
