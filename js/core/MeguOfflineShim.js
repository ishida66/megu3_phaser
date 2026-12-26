// Loaded ONLY in dist-offline/ (right before js/boot.js).
// Leaves the online GitHub Pages version completely untouched.
(() => {
  'use strict';

  const OFFLINE_TESTER_MODE = false; // Set true if you want tester buttons enabled offline.
  const OFFLINE_USER = {
    id: 'offline-local-player',
    email: '',
    user_metadata: { username: 'Player' }
  };

  window.MEGU_OFFLINE = true;
  window.MEGU_BACKEND_CONFIGURED = false;

  const setOfflineSession = () => {
    window.meguAuthUser = OFFLINE_USER;
    window.meguCloudReady = true;
    try { if (typeof meguAuthUser !== 'undefined') meguAuthUser = OFFLINE_USER; } catch (_) {}
    try { if (typeof meguCloudReady !== 'undefined') meguCloudReady = true; } catch (_) {}
  };

  // Hide the login screen immediately and prevent auth overlays from appearing.
  const hideAuthScreen = () => {
    const auth = document.getElementById('megu-auth-screen');
    if (auth) {
      auth.hidden = true;
      auth.style.display = 'none';
    }
  };
  hideAuthScreen();
  document.addEventListener('DOMContentLoaded', hideAuthScreen);
  setOfflineSession();

  // Override account boot so js/boot.js immediately calls startMeguGame().
  window.initializeMeguAccounts = async () => {
    hideAuthScreen();
    setOfflineSession();
    try {
      if (typeof loadGameAttributes === 'function') loadGameAttributes();
    } catch (e) {
      console.warn('[MEGU Offline] Could not load local attributes:', e);
    }
    return OFFLINE_USER;
  };
  window.showMeguAuth = () => hideAuthScreen();
  window.setMeguAuthMessage = () => {};

  // Stub Supabase / online-only functions so nothing errors or waits on network.
  window.saveMeguCloudData = async () => ({ ok: true, offline: true });
  window.fetchMeguPublicProfiles = async () => [];
  window.fetchMeguPublicHouse = async () => null;
  window.fetchMeguPublicCompetitionGuests = async () => [];
  window.meguHasRole = () => OFFLINE_TESTER_MODE;
  window.logoutMeguAccount = async () => {
    console.info('[MEGU Offline] Logout is disabled in offline mode.');
  };
})();