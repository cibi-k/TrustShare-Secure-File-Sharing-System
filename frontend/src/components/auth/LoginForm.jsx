import React, { useState } from 'react';
import { Mail, Lock, ArrowRight, FolderLock, Eye, EyeOff } from 'lucide-react';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';

export const LoginForm = ({ onLogin, onSwitchToRegister }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const demoAccounts = [
    { label: 'User', email: 'intern@trustshare.io', password: 'UserPassword123!' },
    { label: 'Admin', email: 'admin@trustshare.io', password: 'AdminPassword123!' },
    { label: 'Guest', email: 'guest@trustshare.io', password: 'GuestPassword123!' },
  ];

  const handleFillDemo = (acc) => {
    setEmail(acc.email);
    setPassword(acc.password);
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!email || !password) {
      setError('Please enter both your email and password.');
      return;
    }
    setLoading(true);
    try {
      await onLogin(email, password);
    } catch (err) {
      setError(
        err.response?.data?.detail || 'Invalid email or password. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200/80 shadow-lg shadow-slate-200/40 p-7 sm:p-9 animate-slide-up">
      {/* Brand Header */}
      <div className="text-center mb-7">
        <div className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-[#15803D] text-white mb-4 shadow-sm">
          <FolderLock className="w-5 h-5" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Sign in to TrustShare
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Secure file storage and collaboration
        </p>
      </div>

      {error && (
        <div className="mb-5 px-3.5 py-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium animate-fade-in">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Email"
          type="email"
          name="email"
          icon={Mail}
          placeholder="name@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
        />

        <div className="relative">
          <Input
            label="Password"
            type={showPassword ? 'text' : 'password'}
            name="password"
            icon={Lock}
            placeholder="Enter your password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            className="pr-10"
            required
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
            className="absolute right-3 top-[34px] text-slate-400 hover:text-slate-600 transition-colors p-0.5 rounded"
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          isLoading={loading}
          className="w-full mt-2"
        >
          Sign In
        </Button>
      </form>

      {/* Quick Demo Credentials */}
      <div className="mt-6 pt-5 border-t border-slate-100">
        <p className="text-[11px] font-medium text-slate-400 text-center mb-2.5">
          Quick demo access
        </p>
        <div className="grid grid-cols-3 gap-2">
          {demoAccounts.map((acc) => (
            <button
              key={acc.label}
              type="button"
              onClick={() => handleFillDemo(acc)}
              className={`py-1.5 px-2 rounded-lg text-xs font-medium border transition-all duration-150 ${
                email === acc.email
                  ? 'bg-[#DCFCE7] border-[#15803D]/40 text-[#166534]'
                  : 'bg-slate-50/70 hover:bg-[#DCFCE7]/50 border-slate-200/80 text-slate-600 hover:text-[#166534]'
              }`}
              title={`${acc.email}`}
            >
              {acc.label}
            </button>
          ))}
        </div>
      </div>

      {/* Switch to Register */}
      <p className="mt-6 text-center text-xs text-slate-500">
        Don&apos;t have an account?{' '}
        <button
          type="button"
          onClick={onSwitchToRegister}
          className="text-[#15803D] hover:text-[#166534] font-semibold inline-flex items-center gap-1 hover:underline transition-colors"
        >
          Create account
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </p>
    </div>
  );
};
