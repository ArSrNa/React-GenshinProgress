import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import 'tdesign-react/es/style/index.css'; // 少量公共样式

createRoot(document.getElementById('root')!).render(
  <App />
)
