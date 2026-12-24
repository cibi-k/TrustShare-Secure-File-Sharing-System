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

  const login = async (email, password, loginPortal = null) => {
    const payload = { email, password };
    if (loginPortal) payload.login_portal = loginPortal;
    const res = await api.post('/auth/login', payload);
    const { access_token, user: userData } = res.data;
    setAccessToken(access_token, true, userData);
    setToken(access_token);
    setUser(userData);
    return userData;
  };

  const loginWithGoogle = async ({
    credential,
    state,
    challenge_token,
    loginPortal = null,
    requireOnboarding = false,
  }) => {
    const payload = {
      credential,
      state,
      challenge_token,
      require_onboarding: requireOnboarding,
    };
    if (loginPortal) payload.login_portal = loginPortal;
    const res = await api.post('/auth/google', payload);
    if (res.data?.onboarding_required) {
      return res.data;
    }
    const { access_token, user: userData } = res.data;
    setAccessToken(access_token, true, userData);
    setToken(access_token);
    setUser(userData);
    return userData;
  };

  const completeGoogleOnboarding = async ({
    onboardingToken,
    accountType,
    fullName,
    organizationName,
    businessEmail,
    organizationDescription,
  }) => {
    const res = await api.post('/auth/google/complete-onboarding', {
      onboarding_token: onboardingToken,
      account_type: accountType,
      full_name: fullName || undefined,
      organization_name: organizationName || undefined,
      business_email: businessEmail || undefined,
      organization_description: organizationDescription || undefined,
    });
    const { access_token, user: userData } = res.data;
    setAccessToken(access_token, true, userData);
    setToken(access_token);
    setUser(userData);
    return userData;
  };

  const register = async (arg1, emailArg, passwordArg, roleArg = 'User') => {
    const isObj = typeof arg1 === 'object' && arg1 !== null;
    const payload = isObj
      ? {
          full_name: arg1.fullName,
          email: arg1.email,
          password: arg1.password,
          account_type: arg1.accountType || 'individual',
          role:
            arg1.accountType === 'organization'
              ? 'Organization'
              : arg1.accountType === 'external'
                ? 'External'
                : arg1.role || 'User',
          organization_name: arg1.organizationName || undefined,
          business_email: arg1.businessEmail || undefined,
          organization_description: arg1.organizationDescription || undefined,
        }
      : {
          full_name: arg1,
          email: emailArg,
          password: passwordArg,
          role: roleArg,
          account_type: roleArg === 'Organization' ? 'organization' : roleArg === 'Guest' ? 'external' : 'individual',
        };

    await api.post('/auth/register', payload);
    const portal =
      payload.account_type === 'organization'
        ? 'organization'
        : payload.account_type === 'external'
          ? 'external'
          : 'individual';
    return await login(payload.email, payload.password, portal);
  };

  const registerExternalFromInvite = async ({ shareToken, fullName, password }) => {
    const res = await api.post('/auth/register-external-invite', {
      share_token: shareToken,
      full_name: fullName,
      password,
    });
    const { access_token, user: userData } = res.data;
    setAccessToken(access_token, true, userData);
    setToken(access_token);
    setUser(userData);
    return userData;
  };

  const acceptOrgInviteByToken = async ({ inviteToken, fullName, password }) => {
    const res = await api.post(`/organizations/invitations/token/${inviteToken}/accept`, {
      full_name: fullName,
      password,
    });
    const { access_token, user: userData } = res.data;
    setAccessToken(access_token, true, userData);
    setToken(access_token);
    setUser(userData);
    return userData;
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
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        login,
        loginWithGoogle,
        completeGoogleOnboarding,
        register,
        registerExternalFromInvite,
        acceptOrgInviteByToken,
        logout,
        refreshUser,
      }}
    >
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
