import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext'; // <-- THÊM DÒNG NÀY
import { CampaignProvider } from './context/CampaignContext';
import { ColorModeProvider } from './context/ColorModeContext';

import 'bootstrap/dist/css/bootstrap.min.css';
import './index.css';
import App from './App';
import reportWebVitals from './reportWebVitals';

const root = ReactDOM.createRoot(document.getElementById('root'));
root.render(
  <React.StrictMode>
    <BrowserRouter>
      {/* Bọc App trong AuthProvider */}
      <AuthProvider>
        <ColorModeProvider>
          <CampaignProvider>
            <App />
          </CampaignProvider>
        </ColorModeProvider>
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
);

reportWebVitals();