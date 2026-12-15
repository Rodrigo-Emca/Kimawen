import './styles.css';
import { EditableWorldApp } from './editor-app';

const root = document.getElementById('editable-world-root');
if (root) {
  new EditableWorldApp(root);
}
