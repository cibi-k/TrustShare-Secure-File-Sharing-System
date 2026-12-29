import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, ShieldAlert } from 'lucide-react';
import api from '../../services/api';

const GIS_SCRIPT_SRC = 'https://accounts.google.com/gsi/client';

let gisLoadPromise = null;

function loadGoogleIdentityScript() {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Window unavailable'));
  }
  if (window.google?.accounts?.id) {
    return Promise.resolve(window.google);
  }
  if (gisLoadPromise) {
    return gisLoadPromise;
  }

  gisLoadPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${GIS_SCRIPT_SRC}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google));
      existing.addEventListener('error', () => {
        gisLoadPromise = null;
        reject(new Error('Failed to load Google Identity Services script'));
      });
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_SRC;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve(window.google);
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Unable to load Google Sign-In SDK. Check network or browser blockers.'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export function extractGoogleAuthErrorMessage(err) {
  const status = err?.response?.status;
  const detail = err?.response?.data?.detail;
  const raw = typeof detail === 'string' ? detail : err?.message || '';

  if (status === 409) {
    return (
      detail ||
      'An account with this email already exists. Sign in with your password and link Google from Settings.'
    );
  }
  if (status === 403) {
    return detail || 'This Google sign-in attempt was blocked by access control or CSRF checks.';
  }
  if (status === 503) {
    return detail || 'Google authentication is not configured on the server yet.';
  }
  if (/access_denied|cancelled|canceled|popup_closed|dismissed/i.test(raw)) {
    return 'Google sign-in was cancelled before completion. Please try again.';
  }
  if (/unverified|email_verified/i.test(raw)) {
    return 'Your Google email address must be verified before signing in.';
  }
  if (/test user|org_internal|disallowed_useragent|unauthorized_client/i.test(raw)) {
    return 'Google Sign-In is in Testing mode. Ask the project administrator to add your email as an approved test user.';
  }
  return detail || raw || 'Google authentication failed. Please try again.';
}

export const GoogleSignInButton = ({
  onCredential,
  onError,
  mode = 'signin', // 'signin' | 'signup' | 'link'
  disabled = false,
}) => {
  const frontendClientId = (import.meta.env.VITE_GOOGLE_CLIENT_ID || '').trim();
  const buttonContainerRef = useRef(null);
  const challengeRef = useRef(null);
  const submittingRef = useRef(false);
  const onCredentialRef = useRef(onCredential);
  const onErrorRef = useRef(onError);

  const [initializing, setInitializing] = useState(Boolean(frontendClientId));
  const [submitting, setSubmitting] = useState(false);
  const [sdkReady, setSdkReady] = useState(false);
  const [unavailableReason, setUnavailableReason] = useState(
    frontendClientId ? '' : 'Google Sign-In awaits VITE_GOOGLE_CLIENT_ID configuration.'
  );

  onCredentialRef.current = onCredential;
  onErrorRef.current = onError;

  const fetchFreshChallenge = useCallback(async () => {
    const res = await api.get('/auth/google/challenge');
    challengeRef.current = res.data;
    return res.data;
  }, []);

  const handleCredentialResponse = useCallback(
    async (response) => {
      if (submittingRef.current) return;
      if (!response?.credential) {
        onErrorRef.current?.('Google sign-in was cancelled or returned no credential.');
        return;
      }

      const activeChallenge = challengeRef.current;
      if (!activeChallenge?.state || !activeChallenge?.challenge_token) {
        onErrorRef.current?.('OAuth security challenge missing. Please refresh and try again.');
        return;
      }

      submittingRef.current = true;
      setSubmitting(true);
      try {
        await onCredentialRef.current?.({
          credential: response.credential,
          state: activeChallenge.state,
          challenge_token: activeChallenge.challenge_token,
        });
      } catch (err) {
        onErrorRef.current?.(extractGoogleAuthErrorMessage(err));
        try {
          const nextChallenge = await fetchFreshChallenge();
          if (nextChallenge?.configured && window.google?.accounts?.id) {
            window.google.accounts.id.initialize({
              client_id: frontendClientId,
              nonce: nextChallenge.nonce,
              ux_mode: 'popup',
              cancel_on_tap_outside: true,
              callback: handleCredentialResponse,
            });
          }
        } catch {
          // Ignore follow-up challenge refresh error
        }
      } finally {
        submittingRef.current = false;
        setSubmitting(false);
      }
    },
    [fetchFreshChallenge, frontendClientId]
  );

  const initializeGoogleButton = useCallback(async () => {
    if (!frontendClientId) {
      setInitializing(false);
      setSdkReady(false);
      return;
    }

    setInitializing(true);
    setUnavailableReason('');
    try {
      const [googleObj, challenge] = await Promise.all([
        loadGoogleIdentityScript(),
        fetchFreshChallenge(),
      ]);

      if (!challenge?.configured) {
        setUnavailableReason('Backend Google OAuth (GOOGLE_CLIENT_ID) is not configured yet.');
        setSdkReady(false);
        return;
      }

      if (!googleObj?.accounts?.id || !buttonContainerRef.current) {
        setUnavailableReason('Google Identity Services did not initialize in this browser.');
        setSdkReady(false);
        return;
      }

      googleObj.accounts.id.initialize({
        client_id: frontendClientId,
        nonce: challenge.nonce,
        ux_mode: 'popup',
        cancel_on_tap_outside: true,
        callback: handleCredentialResponse,
        error_callback: (err) => {
          const type = err?.type || '';
          if (type === 'popup_closed') {
            onErrorRef.current?.('Google sign-in popup was closed before completing authentication.');
          } else if (type === 'popup_failed_to_open') {
            onErrorRef.current?.('Google sign-in popup was blocked by your browser. Please allow popups and try again.');
          } else {
            onErrorRef.current?.('Google sign-in could not be completed. Confirm your account is an approved test user if the app is in Testing mode.');
          }
        },
      });

      const renderSizedButton = () => {
        if (!window.google?.accounts?.id || !buttonContainerRef.current) return;
        const measured = Math.floor(
          buttonContainerRef.current.getBoundingClientRect().width ||
            buttonContainerRef.current.offsetWidth ||
            300
        );
        const containerWidth = Math.min(Math.max(measured, 200), 390);
        buttonContainerRef.current.innerHTML = '';
        window.google.accounts.id.renderButton(buttonContainerRef.current, {
          type: 'standard',
          theme: 'outline',
          size: 'large',
          text: mode === 'link' ? 'continue_with' : mode === 'signup' ? 'signup_with' : 'signin_with',
          shape: 'pill',
          logo_alignment: 'left',
          width: containerWidth,
        });
      };

      renderSizedButton();
      setSdkReady(true);
    } catch (err) {
      setUnavailableReason(extractGoogleAuthErrorMessage(err));
      setSdkReady(false);
    } finally {
      setInitializing(false);
    }
  }, [fetchFreshChallenge, frontendClientId, mode]);

  useEffect(() => {
    initializeGoogleButton();
  }, [initializeGoogleButton]);

  useEffect(() => {
    if (!sdkReady || !buttonContainerRef.current || typeof ResizeObserver === 'undefined') return undefined;
    let lastWidth = Math.floor(buttonContainerRef.current.getBoundingClientRect().width || 0);
    const observer = new ResizeObserver((entries) => {
      const nextWidth = Math.floor(entries[0]?.contentRect?.width || 0);
      if (!nextWidth || Math.abs(nextWidth - lastWidth) < 6) return;
      lastWidth = nextWidth;
      if (!window.google?.accounts?.id || !buttonContainerRef.current) return;
      const clamped = Math.min(Math.max(nextWidth, 200), 390);
      buttonContainerRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(buttonContainerRef.current, {
        type: 'standard',
        theme: 'outline',
        size: 'large',
        text: mode === 'link' ? 'continue_with' : mode === 'signup' ? 'signup_with' : 'signin_with',
        shape: 'pill',
        logo_alignment: 'left',
        width: clamped,
      });
    });
    observer.observe(buttonContainerRef.current);
    return () => observer.disconnect();
  }, [sdkReady, mode]);

  if (!frontendClientId || unavailableReason) {
    return (
      <div className="w-full rounded-xl border border-[#191A23]/15 bg-[#F3F3F3] px-3.5 py-2.5 text-xs text-[#344256] flex items-center gap-2.5">
        <ShieldAlert className="w-4 h-4 text-[#191A23] shrink-0" aria-hidden="true" />
        <span>
          {unavailableReason || 'Google Sign-In is disabled until VITE_GOOGLE_CLIENT_ID is configured.'}
        </span>
      </div>
    );
  }

  return (
    <div className="relative w-full max-w-full overflow-hidden">
      <div
        ref={buttonContainerRef}
        className={`w-full max-w-full overflow-hidden flex justify-center min-h-[42px] transition-opacity ${
          disabled || submitting ? 'opacity-50 pointer-events-none' : 'opacity-100'
        }`}
        aria-label={mode === 'link' ? 'Link Google Account' : 'Sign in with Google'}
      />
      {(initializing || submitting) && (
        <div className="mt-2 flex items-center justify-center gap-2 text-xs font-medium text-[#191A23]">
          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          <span>{submitting ? 'Verifying Google identity…' : 'Loading Google Sign-In…'}</span>
        </div>
      )}
      {!initializing && !sdkReady && !unavailableReason && (
        <p className="mt-1.5 text-center text-xs text-[#344256]">
          Preparing Google Sign-In button…
        </p>
      )}
    </div>
  );
};
