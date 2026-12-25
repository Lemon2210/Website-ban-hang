import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import api from '../api';

export const DEFAULT_STORE_SETTINGS = { shippingFee: 30000, freeShippingThreshold: 0, shippingRates: [] };

const CampaignContext = createContext({
  campaign: null,
  settings: DEFAULT_STORE_SETTINGS,
  loading: true,
  refresh: async () => {},
});

const THEME_STORAGE_KEY = 'lemon-campaign-theme';
const ALLOWED_THEMES = new Set(['default', 'noel', 'tet']);

const getCachedTheme = () => {
  if (typeof window === 'undefined') return 'default';
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return ALLOWED_THEMES.has(saved) ? saved : 'default';
  } catch {
    return 'default';
  }
};

export const CampaignProvider = ({ children }) => {
  const [campaign, setCampaign] = useState(null);
  const [settings, setSettings] = useState(DEFAULT_STORE_SETTINGS);
  const [loading, setLoading] = useState(true);
  const location = useLocation();

  const refresh = useCallback(async () => {
    const [campaignResult, settingsResult] = await Promise.allSettled([
      api.get('/campaigns/active'),
      api.get('/settings/public'),
    ]);
    if (campaignResult.status === 'fulfilled') {
      const nextCampaign = campaignResult.value.data?.campaign || null;
      setCampaign(nextCampaign);
      const nextTheme = ALLOWED_THEMES.has(nextCampaign?.theme) ? nextCampaign.theme : 'default';
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, nextTheme);
      } catch {
        // ignore storage errors
      }
    }
    if (settingsResult.status === 'fulfilled' && settingsResult.value.data) {
      setSettings({ ...DEFAULT_STORE_SETTINGS, ...settingsResult.value.data });
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  useEffect(() => {
    const isAdmin = location.pathname.startsWith('/admin');
    const resolvedTheme = loading
      ? getCachedTheme()
      : (ALLOWED_THEMES.has(campaign?.theme) ? campaign.theme : 'default');
    document.documentElement.setAttribute('data-theme', isAdmin ? 'default' : resolvedTheme);
  }, [campaign, loading, location.pathname]);

  const value = useMemo(
    () => ({ campaign, settings, loading, refresh }),
    [campaign, settings, loading, refresh]
  );

  return <CampaignContext.Provider value={value}>{children}</CampaignContext.Provider>;
};

export const useCampaign = () => useContext(CampaignContext);
