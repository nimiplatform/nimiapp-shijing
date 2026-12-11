import { mountShijing } from './shell/mount-shijing.js';

const dispose = mountShijing({ kind: 'web' });
if (import.meta.hot) import.meta.hot.dispose(dispose);
