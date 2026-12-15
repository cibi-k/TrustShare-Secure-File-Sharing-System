import React, { createContext, useContext, useState, useEffect } from 'react';
import api, {
  getAccessToken,
  refreshSessionCookie,
  setAccessToken,
  subscribeAuthChannel,
} from '../services/api';

const AuthContext = createContext(null);

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const initAuth = async () => {
      try {
        const data = await refreshSessionCookie(false);
        if (!active) return;
        setToken(data.access_token || getAccessToken());
        if (data.user) {
          setUser(data.user);
        } else {
          const meRes = await api.get('/auth/me');
          if (!active) return;
          setUser(meRes.data);
        }
      } catch {
        if (!active) return;
        setAccessToken(null, false);
        setToken(null);
        setUser(null);
      } finally {
        if (active) setLoading(false);
      }
    };

    initAuth();

    const handleExpired = () => {
      setAccessToken(null, false);
      setUser(null);
      setToken(null);
    };
    const handleRefreshed = (ev) => {
      if (ev.detail?.access_token) setToken(ev.detail.access_token);
      if (ev.detail?.user) setUser(ev.detail.user);
    };
    const unsubChannel = subscribeAuthChannel((msg) => {
      if (msg.type === 'LOGOUT') {
        setUser(null);
        setToken(null);
      } else if (msg.type === 'TOKEN_REFRESHED') {
        setToken(msg.access_token || null);
        if (msg.user) setUser(msg.user);
      }
    });

    window.addEventListener('trustshare_auth_expired', handleExpired);
    window.addEventListener('trustshare_token_refreshed', handleRefreshed);
    return () => {
      active = false;
      unsubChannel();
      window.removeEventListener('trustshare_auth_expired', handleExpired);
      window.removeEventListener('trustshare_token_refreshed', handleRefreshed);
    };
  }, []);

  const login = async (email, password) => {
    const res = await api.post('/auth/login', { email, password });
    const { access_token, user: userData } = res.data;
    setAccessToken(access_token, true, userData);
    setToken(access_token);
    setUser(userData);
    return userData;
  };

  const loginWithGoogle = async ({ credential, state, challenge_token }) => {
    const res = await api.post('/auth/google', { credential, state, challenge_token });
    const { access_token, user: userData } = res.data;
    setAccessToken(access_token, true, userData);
    setToken(access_token);
    setUser(userData);
    return userData;
  };

  const register = async (fullName, email, password, role = 'User') => {
    await api.post('/auth/register', {
      full_name: fullName,
      email,
      password,
      role,
    });
    return await login(email, password);
  };

  const logout = async () => {
    try {
      if (token || getAccessToken()) {
        await api.post('/auth/logout', {});
      }
    } catch {
      // Ignore network errors on logout
    } finally {
      setAccessToken(null, true);
      setToken(null);
      setUser(null);
    }
  };

  const refreshUser = async () => {
    try {
      const res = await api.get('/auth/me');
      setUser(res.data);
    } catch (err) {
      console.error('Failed to refresh user profile:', err);
    }
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, loginWithGoogle, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
