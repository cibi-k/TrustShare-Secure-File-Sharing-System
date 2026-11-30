import React, { useState } from 'react';
import { Mail, Lock, User, Shield, ArrowLeft, FolderLock } from 'lucide-react';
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
      setError('Passwords do not match. Please re-enter.');
      return;
    }
    if (password.length < 6) {
      setError('Password must contain at least 6 characters.');
      return;
    }

    setLoading(true);
    try {
      await onRegister(fullName, email, password, role);
    } catch (err) {
      setError(
        err.response?.data?.detail || 'Registration failed. Please check your details and try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const roles = [
    { id: 'User', label: 'Standard User', desc: 'Upload, manage, and share' },
    { id: 'Admin', label: 'Administrator', desc: 'Full system & audit control' },
    { id: 'Guest', label: 'Guest (Audit)', desc: 'Read-only asset inspection' },
  ];

  return (
    <div className="w-full max-w-md bg-white rounded-2xl shadow-xl border border-slate-200/80 p-8 sm:p-10">
      <div className="text-center mb-6">
        <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-[#15803D] text-white shadow-md shadow-emerald-700/20 mb-3">
          <FolderLock className="w-6 h-6 text-white" />
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-slate-900">Create TrustShare Account</h2>
        <p className="text-sm text-slate-500 mt-1">Start collaborating with secure role-based access</p>
      </div>

      {error && (
        <div className="mb-5 p-3.5 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-700 font-medium leading-relaxed">
          {error}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3.5">
        <Input
          label="Full Name"
          type="text"
          name="fullName"
          icon={User}
          placeholder="e.g. Alex Morgan"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          required
        />

        <Input
          label="Work Email Address"
          type="email"
          name="email"
          icon={Mail}
          placeholder="name@organization.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />

        <Input
          label="Master Password"
          type="password"
          name="password"
          icon={Lock}
          placeholder="Minimum 6 characters"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />

        <Input
          label="Confirm Password"
          type="password"
          name="confirmPassword"
          icon={Lock}
          placeholder="Repeat master password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          required
        />

        <div className="pt-1">
          <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
            Role-Based Access Tier
          </label>
          <div className="grid grid-cols-3 gap-2">
            {roles.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRole(r.id)}
                className={`py-2 px-2 text-xs font-semibold rounded-lg border transition-all text-center flex flex-col items-center justify-center ${
                  role === r.id
                    ? 'bg-[#DCFCE7] text-[#166534] border-[#15803D]'
                    : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                }`}
              >
                <span>{r.label}</span>
              </button>
            ))}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            {roles.find((r) => r.id === role)?.desc}
          </p>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          isLoading={loading}
          className="w-full mt-4"
        >
          Complete Registration
        </Button>
      </form>

      <div className="mt-6 pt-5 border-t border-slate-100 text-center">
        <p className="text-xs text-slate-500">
          Already registered?{' '}
          <button
            onClick={onSwitchToLogin}
            className="text-[#15803D] font-semibold hover:underline inline-flex items-center gap-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Sign in instead
          </button>
        </p>
      </div>
    </div>
  );
};
