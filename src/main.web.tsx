import { mountShijing } from './shell/mount-shijing.js';
import './web.css';

const dispose = mountShijing({ kind: 'web' });
if (import.meta.hot) import.meta.hot.dispose(dispose);
