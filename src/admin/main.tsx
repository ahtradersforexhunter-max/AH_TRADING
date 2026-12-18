import React from 'react';
import ReactDOM from 'react-dom/client';
import '../index.css';
import AdminPanelApp from './AdminPanelApp';

ReactDOM.createRoot(document.getElementById('admin-root')!).render(
  <React.StrictMode>
    <AdminPanelApp />
  </React.StrictMode>
);
