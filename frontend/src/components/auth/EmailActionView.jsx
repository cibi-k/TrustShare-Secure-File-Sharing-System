import React, { useEffect, useState } from 'react';
import {
  Mail,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  ArrowLeft,
  FolderLock,
  Loader2,
  Eye,
  EyeOff,
} from 'lucide-react';
import api from '../../services/api';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';

export const EmailActionView = ({
  mode, // 'verify-email' | 'forgot-password' | 'reset-password'
  token,
  onSuccessRefresh,
  onBackToLogin,
  onBackToLanding,
}) => {
  const [email, setEmail] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [loading, setLoading] = useState(mode === 'verify-email');
  const [statusMessage, setStatusMessage] = useState('');
  const [error, setError] = useState('');
  const [completed, setCompleted] = useState(false);

  useEffect(() => {
    if (mode !== 'verify-email') return;
    if (!token) {
      setLoading(false);
      setError('Missing verification token in URL.');
      return;
    }

    let cancelled = false;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await api.post('/auth/verify-email', { token });
        if (!cancelled) {
          setCompleted(true);
          setStatusMessage(res.data?.message || 'Email address verified successfully.');
          onSuccessRefresh?.();
        }
      } catch (err) {
        if (!cancelled) {
          setError(err?.response?.data?.detail || 'Verification link is invalid, expired, or already used.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [mode, token]);

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMessage('');
    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post('/auth/forgot-password', { email: email.trim() });
      setCompleted(true);
      setStatusMessage(
        res.data?.message ||
          'If an account exists for that email address, a password reset link has been sent.'
      );
    } catch (err) {
      setError(err?.response?.data?.detail || 'Unable to process password reset request right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setStatusMessage('');
    if (!token) {
      setError('Missing reset token in URL.');
      return;
    }
    if (newPassword.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }
    setLoading(true);
    try {
      const res = await api.post('/auth/reset-password', {
        token,
        new_password: newPassword,
      });
      setCompleted(true);
      setStatusMessage(res.data?.message || 'Password updated cleanly. You can sign in now.');
    } catch (err) {
      setError(err?.response?.data?.detail || 'Reset link is invalid, expired, or already used.');
    } finally {
      setLoading(false);
    }
  };

  const heading =
    mode === 'verify-email'
      ? 'Email Verification'
      : mode === 'reset-password'
        ? 'Set a New Password'
        : 'Reset Your Password';

  return (
    <div className="glass-panel rounded-2xl p-7 sm:p-9 w-full max-w-md mx-auto animate-fade-in">
      {onBackToLanding && (
        <button
          type="button"
          onClick={onBackToLanding}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#344256] hover:text-[#166534] mb-5 transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to overview
        </button>
      )}

      <div className="mb-6">
        <div className="flex items-center gap-2.5 mb-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#166534] to-[#15803D] flex items-center justify-center shadow-md shadow-[#166534]/20">
            <FolderLock className="w-5 h-5 text-white" strokeWidth={1.75} />
          </div>
          <span className="font-serif text-2xl font-bold text-[#101722] tracking-tight">TrustShare</span>
        </div>
        <h2 className="font-serif text-xl font-semibold text-[#101722]">{heading}</h2>
      </div>

      {error && (
        <div
          role="alert"
          className="mb-4 p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 text-sm flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {completed && statusMessage && (
        <div className="mb-5 p-4 rounded-xl bg-[#DCFCE7]/60 border border-[#166534]/20 text-[#166534] text-sm flex items-start gap-2.5">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{statusMessage}</span>
        </div>
      )}

      {mode === 'verify-email' && loading && (
        <div className="py-6 flex items-center justify-center gap-2 text-sm text-[#344256]">
          <Loader2 className="w-4 h-4 animate-spin text-[#15803D]" />
          <span>Confirming verification token...</span>
        </div>
      )}

      {mode === 'forgot-password' && !completed && (
        <form onSubmit={handleForgotSubmit} className="space-y-4">
          <p className="text-sm text-[#344256]">
            Enter the email address associated with your TrustShare account to receive a single-use reset link.
          </p>
          <Input
            label="Email Address"
            type="email"
            name="forgotEmail"
            icon={Mail}
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@domain.com"
            required
          />
          <Button type="submit" variant="primary" size="lg" isLoading={loading} className="w-full">
            Send Reset Link
          </Button>
        </form>
      )}

      {mode === 'reset-password' && !completed && (
        <form onSubmit={handleResetSubmit} className="space-y-4">
          <Input
            label="New Password"
            type={showPassword ? 'text' : 'password'}
            name="resetNewPassword"
            icon={KeyRound}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Min. 8 characters"
            required
            rightElement={
              <button
                type="button"
                onClick={() => setShowPassword((p) => !p)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="text-[#4B5563] hover:text-[#166534]"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            }
          />
          <Input
            label="Confirm New Password"
            type={showPassword ? 'text' : 'password'}
            name="resetConfirmPassword"
            icon={KeyRound}
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="Re-enter password"
            required
          />
          <Button type="submit" variant="primary" size="lg" isLoading={loading} className="w-full">
            Update Password
          </Button>
        </form>
      )}

      <div className="mt-6 text-center">
        <button
          type="button"
          onClick={onBackToLogin}
          className="text-sm font-medium text-[#15803D] hover:text-[#166534] underline underline-offset-2"
        >
          Return to Sign In
        </button>
      </div>
    </div>
  );
};
