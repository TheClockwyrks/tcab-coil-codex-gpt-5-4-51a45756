import './styles.css';
import { CoilApp } from './app';

const root = document.querySelector<HTMLDivElement>('#app');

if (!root) {
  throw new Error('Missing #app root');
}

const shell = document.createElement('div');
shell.className = 'shell';

const frame = document.createElement('div');
frame.className = 'stage-frame';

const canvas = document.createElement('canvas');
canvas.width = 1280;
canvas.height = 720;
frame.appendChild(canvas);
shell.appendChild(frame);
root.appendChild(shell);

const app = new CoilApp(canvas);
app.start();
