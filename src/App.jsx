import React, { useEffect, useState } from 'react';
import Login from './Login.jsx';
import ShopList from './ShopList.jsx';
import NewShop from './NewShop.jsx';
import ShopPage from './ShopPage.jsx';
import { useRoute } from './router.js';
import { logout, setOnExpired } from './api.js';
import { session } from './session.js';

export default function App() {
  const [admin, setAdmin] = useState(() => (session.get() || {}).admin || null);
  const [notice, setNotice] = useState(null);
  const route = useRoute();

  // The api client calls this when the refresh also failed: back to the login with the banner.
  useEffect(() => {
    setOnExpired(() => { setAdmin(null); setNotice('expired'); });
    return () => setOnExpired(null);
  }, []);

  const doLogout = async () => { await logout(); setNotice(null); setAdmin(null); };

  if (!admin) return <Login notice={notice} onLoggedIn={(a) => { setNotice(null); setAdmin(a); }} />;

  if (route.name === 'list') return <ShopList admin={admin} onLogout={doLogout} />;

  if (route.name === 'new') return <NewShop admin={admin} onLogout={doLogout} />;
  return <ShopPage key={route.id} id={route.id} admin={admin} onLogout={doLogout} />;
}
