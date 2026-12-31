import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { loadHanziFonts } from './data/fonts';
import { registerOfflineShell } from './native/shell';
import './styles/fonts.css';
import './styles/tokens.css';
import './styles/base.css';
import './styles/components.css';
import './styles/screens.css';
import './styles/exam.css';
import './styles/packs.css';

const root = document.getElementById('root');
if (!root) throw new Error('Root element is missing');

void loadHanziFonts();
createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
void registerOfflineShell();
