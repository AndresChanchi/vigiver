// SPDX-License-Identifier: MIT OR Apache-2.0
import {createRoot} from 'react-dom/client';
import App from './app.tsx';
const root=document.getElementById('root');if(!root)throw Error('Missing application root');createRoot(root).render(<App/>);
