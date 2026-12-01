import React, { useState } from 'react';
import { Mail, Lock, User, ArrowLeft, FolderLock } from 'lucide-react';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';

export const RegisterForm = ({ onRegister, onSwitchToLogin }) => {
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [role, setRole] = useState('User');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      await onRegister(fullName, email, password, role);
    } catch (err) {
      setError(
        err.response?.data?.detail || 'Registration failed. Please check your details.'
      );
    } finally {
      setLoading(false);
    }
  };

  const roles = [
    { id: 'User', label: 'User', desc: 'Upload, manage, and share files' },
    { id: 'Admin', label: 'Admin', desc: 'Full workspace and user oversight' },
    { id: 'Guest', label: 'Guest', desc: 'Read-only viewing and download access' },
  ];

  return (
    <div className="w-full max-w-md bg-white rounded-2xl border border-slate-200/80 shadow-lg shadow-slate-200/40 p-7 sm:p-9 animate-slide-up">
      <div className="text-center mb-6">
        <div className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-[#15803D] text-white mb-4 shadow-sm">
          <FolderLock className="w-5 h-5" />
        </div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900">
          Create your account
        </h1>
        <p className="text-sm text-slate-500 mt-1">
          Get started with TrustShare secure storage
        </p>
      </div>

      {error && (
        <div className="mb-5 px-3.5 py-2.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium animate-fade-in">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <Input
          label="Full name"
          type="text"
          name="fullName"
          icon={User}
          placeholder="Alex Morgan"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          autoComplete="name"
          required
        />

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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input
            label="Password"
            type="password"
            name="password"
            icon={Lock}
            placeholder="Min. 6 chars"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            required
          />

          <Input
            label="Confirm password"
            type="password"
            name="confirmPassword"
            icon={Lock}
            placeholder="Repeat password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            autoComplete="new-password"
            required
          />
        </div>

        <div className="pt-1">
          <label className="block text-xs font-medium text-slate-700 mb-1.5">
            Account role
          </label>
          <div className="grid grid-cols-3 gap-2">
            {roles.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRole(r.id)}
                className={`py-2 px-2 text-xs font-medium rounded-xl border transition-all duration-150 ${
                  role === r.id
                    ? 'bg-[#DCFCE7] text-[#166534] border-[#15803D]'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-400 mt-1.5">
            {roles.find((r) => r.id === role)?.desc}
          </p>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          isLoading={loading}
          className="w-full mt-2"
        >
          Create Account
        </Button>
      </form>

      <p className="mt-6 text-center text-xs text-slate-500">
        Already have an account?{' '}
        <button
          type="button"
          onClick={onSwitchToLogin}
          className="text-[#15803D] hover:text-[#166534] font-semibold inline-flex items-center gap-1 hover:underline transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Sign in
        </button>
      </p>
    </div>
  );
};
