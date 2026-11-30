import React, { useState } from 'react';
import { Mail, Lock, ShieldCheck, ArrowRight, FolderLock, Sparkles, UserCheck } from 'lucide-react';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';

export const LoginForm = ({ onLogin, onSwitchToRegister }) => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const demoAccounts = [
    { label: 'Standard User', email: 'intern@trustshare.io', password: 'UserPassword123!' },
    { label: 'Administrator', email: 'admin@trustshare.io', password: 'AdminPassword123!' },
    { label: 'Guest Auditor', email: 'guest@trustshare.io', password: 'GuestPassword123!' },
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
      setError('Please provide both your email address and password.');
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
    <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200/80 p-8 sm:p-10">
      {/* Brand Icon & Heading */}
      <div className="text-center mb-6">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-[#15803D] text-white shadow-md shadow-emerald-700/20 mb-3">
          <FolderLock className="w-6 h-6 text-white" />
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">Welcome to TrustShare</h2>
        <p className="text-sm text-slate-500 mt-1">Sign in to access your secure enterprise vault</p>
      </div>

      {/* Demo Credentials Quick-Fill Chips */}
      <div className="mb-5 p-3 bg-emerald-50/70 border border-emerald-200/80 rounded-xl">
        <div className="flex items-center justify-between text-xs font-semibold text-[#166534] mb-2">
          <span className="flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#15803D]" />
            Demonstration Credentials:
          </span>
          <span className="text-[10px] text-emerald-700">One-click fill</span>
        </div>
        <div className="grid grid-cols-3 gap-1.5">
          {demoAccounts.map((acc, i) => (
            <button
              key={i}
              type="button"
              onClick={() => handleFillDemo(acc)}
              className="py-1 px-1.5 bg-white hover:bg-emerald-100 text-slate-700 hover:text-[#166534] text-[11px] font-medium rounded-lg border border-emerald-200 shadow-2xs transition-all text-center truncate"
              title={`${acc.email} / ${acc.password}`}
            >
              {acc.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="mb-5 p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium leading-relaxed">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="Work Email Address"
          type="email"
          name="email"
          icon={Mail}
          placeholder="name@company.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <Input
          label="Password"
          type="password"
          name="password"
          icon={Lock}
          placeholder="••••••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        <div className="flex items-center justify-between text-xs pt-1">
          <label className="flex items-center text-slate-600 cursor-pointer select-none">
            <input 
              type="checkbox" 
              defaultChecked 
              className="rounded border-slate-300 text-[#15803D] focus:ring-[#15803D] mr-2" 
            />
            Remember device
          </label>
          <span className="text-[#15803D] hover:underline cursor-pointer font-medium">Forgot password?</span>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          isLoading={loading}
          className="w-full mt-2"
        >
          Sign In to Vault
        </Button>
      </form>

      {/* Switch to Register */}
      <div className="mt-6 pt-5 border-t border-slate-100 text-center">
        <p className="text-xs text-slate-500">
          New to TrustShare?{' '}
          <button
            onClick={onSwitchToRegister}
            className="text-[#15803D] font-semibold hover:underline inline-flex items-center gap-1"
          >
            Create an account <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </p>
      </div>
    </div>
  );
};
