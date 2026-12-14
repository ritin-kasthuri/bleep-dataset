import './styles/main.css';
import { AppController } from './app';

const root = document.getElementById('app');
if (root) new AppController(root).start();
