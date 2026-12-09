import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Building2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  ShieldCheck,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { apiFetch, setToken } from '../services/api';
import { AuthUser } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

const DEMO_ACCOUNTS = [
  { label: 'Commander', email: 'admin@reliefai.demo', role: 'ADMIN', badge: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40' },
  { label: 'Field Responder', email: 'responder@reliefai.demo', role: 'RESPONDER', badge: 'bg-blue-500/20 text-blue-300 border-blue-500/40' },
  { label: 'MedCare Supplier', email: 'supplier@reliefai.demo', role: 'SUPPLIER', badge: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/40' },
  { label: 'Seva NGO Hub', email: 'ngo@reliefai.demo', role: 'NGO', badge: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40' },
  { label: 'Citizen User', email: 'citizen@reliefai.demo', role: 'CITIZEN', badge: 'bg-rose-500/20 text-rose-300 border-rose-500/40' },
];

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, onAuthenticated }) => {
  const [tab, setTab] = useState<'login' | 'register'>('login');

  // Login state
  const [email, setEmail] = useState('admin@reliefai.demo');
  const [password, setPassword] = useState('reliefai123');
  const [showPassword, setShowPassword] = useState(false);

  // Register state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regRole, setRegRole] = useState<'citizen' | 'supplier' | 'ngo'>('citizen');
  const [regOrgName, setRegOrgName] = useState('');
  const [regRegion, setRegRegion] = useState('Krishna-Guntur Delta');
  const [regLang, setRegLang] = useState<'en' | 'te' | 'hi'>('en');

  const [loading, setLoading] = useState(false);
  const [activeDemoEmail, setActiveDemoEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleLogin = async (loginEmail = email, loginPass = password, isDemoClick = false) => {
    const cleanEmail = loginEmail.trim();
    if (!cleanEmail || !loginPass) {
      setError('Please enter both email and password.');
      return;
    }
    setLoading(true);
    setActiveDemoEmail(isDemoClick ? cleanEmail : null);
    setError(null);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: cleanEmail, password: loginPass }),
      });
      setToken(res.token);
      onAuthenticated(res.user);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
      setActiveDemoEmail(null);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (regName.trim().length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (regPassword.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if ((regRole === 'supplier' || regRole === 'ngo') && regOrgName.trim().length < 2) {
      setError('Please enter your organization name.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: regName.trim(),
          email: regEmail.trim(),
          password: regPassword,
          role: regRole,
          languagePref: regLang,
          organizationName: regOrgName.trim() || undefined,
          region: regRegion.trim() || undefined,
        }),
      });
      setToken(res.token);
      onAuthenticated(res.user);
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[1100] bg-slate-950/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="RELIEFAI Authentication"
        className="w-full max-w-lg max-h-[94vh] overflow-y-auto rounded-2xl border border-cyan-500/30 bg-[#081226]/95 backdrop-blur-xl shadow-2xl shadow-cyan-950/60 my-auto"
      >
        {/* Top Banner */}
        <div className="px-5 py-3.5 border-b border-slate-800/80 flex items-center justify-between bg-gradient-to-r from-cyan-500/10 via-blue-600/10 to-transparent">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-400/30 text-cyan-300">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white tracking-tight">RELIEFAI Secure Access</h3>
              <p className="text-[11px] text-slate-400">Encrypted session & role-based command authorization</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Sign-In Dialog"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800/70 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-3.5">
          {/* Sign In / Create Account Tab Switcher */}
          <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-900/90 border border-slate-800 text-xs font-bold">
            <button
              type="button"
              onClick={() => {
                setTab('login');
                setError(null);
              }}
              className={`py-2 rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer ${
                tab === 'login'
                  ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <Lock className="w-3.5 h-3.5" /> Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('register');
                setError(null);
              }}
              className={`py-2 rounded-lg flex items-center justify-center gap-1.5 transition cursor-pointer ${
                tab === 'register'
                  ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white shadow'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              <UserPlus className="w-3.5 h-3.5" /> Create Account
            </button>
          </div>

          {tab === 'login' ? (
            <>
              {/* Quick Demo Role Switcher */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-cyan-400 uppercase tracking-wider">
                    One-Click Demo Role Access
                  </span>
                  <span className="text-[10px] text-slate-400 font-mono">Pass: reliefai123</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {DEMO_ACCOUNTS.map((acc) => {
                    const isSpinning = loading && activeDemoEmail === acc.email;
                    return (
                      <button
                        key={acc.email}
                        type="button"
                        disabled={loading}
                        onClick={() => {
                          setEmail(acc.email);
                          setPassword('reliefai123');
                          handleLogin(acc.email, 'reliefai123', true);
                        }}
                        className="text-left px-3 py-2 rounded-xl border border-slate-700/80 bg-slate-900/60 hover:border-cyan-400/60 hover:bg-cyan-500/10 disabled:opacity-60 transition text-xs cursor-pointer flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-100 truncate">{acc.label}</div>
                          <div className="text-[11px] text-slate-400 truncate">{acc.email}</div>
                        </div>
                        {isSpinning ? (
                          <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin shrink-0" />
                        ) : (
                          <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded border shrink-0 ${acc.badge}`}>
                            {acc.role}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Manual Credentials Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleLogin();
                }}
                className="space-y-3.5 pt-3 border-t border-slate-800/80"
              >
                <div>
                  <label htmlFor="auth-login-email" className="block text-xs font-medium text-slate-300 mb-1">Email Address</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
                    <input
                      id="auth-login-email"
                      type="email"
                      autoComplete="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@reliefai.demo"
                      className="w-full rounded-xl bg-slate-900/90 border border-slate-700 pl-9 pr-3 py-2 text-sm text-white focus:border-cyan-400 outline-none"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="auth-login-password" className="block text-xs font-medium text-slate-300 mb-1">Password</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
                    <input
                      id="auth-login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Enter your password"
                      className="w-full rounded-xl bg-slate-900/90 border border-slate-700 pl-9 pr-10 py-2 text-sm text-white focus:border-cyan-400 outline-none"
                      required
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-2 p-0.5 text-slate-400 hover:text-cyan-300 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {error && (
                  <div className="text-xs text-rose-300 bg-rose-500/15 border border-rose-500/40 rounded-xl p-3">
                    {error}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-cyan-950/40 cursor-pointer"
                >
                  {loading && !activeDemoEmail ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Lock className="w-4 h-4" />
                  )}
                  {loading && !activeDemoEmail ? 'Authenticating...' : 'Sign In to RELIEFAI'}
                </button>
              </form>
            </>
          ) : (
            /* Create Account Form */
            <form onSubmit={handleRegister} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="auth-reg-name" className="block text-slate-300 mb-1">Full Name</label>
                  <div className="relative">
                    <User className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
                    <input
                      id="auth-reg-name"
                      type="text"
                      required
                      value={regName}
                      onChange={(e) => setRegName(e.target.value)}
                      placeholder="Your full name"
                      className="w-full rounded-xl bg-slate-900/90 border border-slate-700 pl-8 pr-3 py-2 text-white focus:border-cyan-400 outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="auth-reg-role" className="block text-slate-300 mb-1">Account Role</label>
                  <select
                    id="auth-reg-role"
                    value={regRole}
                    onChange={(e) => setRegRole(e.target.value as 'citizen' | 'supplier' | 'ngo')}
                    className="w-full rounded-xl bg-slate-900/90 border border-slate-700 px-3 py-2 text-white focus:border-cyan-400 outline-none"
                  >
                    <option value="citizen">Citizen</option>
                    <option value="supplier">Supplier</option>
                    <option value="ngo">NGO / Relief Org</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="auth-reg-email" className="block text-slate-300 mb-1">Email Address</label>
                <div className="relative">
                  <Mail className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
                  <input
                    id="auth-reg-email"
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="you@organization.org"
                    className="w-full rounded-xl bg-slate-900/90 border border-slate-700 pl-8 pr-3 py-2 text-white focus:border-cyan-400 outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="auth-reg-password" className="block text-slate-300 mb-1">Password (min 6 chars)</label>
                  <div className="relative">
                    <Lock className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
                    <input
                      id="auth-reg-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Create strong password"
                      className="w-full rounded-xl bg-slate-900/90 border border-slate-700 pl-8 pr-8 py-2 text-white focus:border-cyan-400 outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-2 text-slate-400 hover:text-cyan-300 cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label htmlFor="auth-reg-lang" className="block text-slate-300 mb-1">Language Preference</label>
                  <select
                    id="auth-reg-lang"
                    value={regLang}
                    onChange={(e) => setRegLang(e.target.value as 'en' | 'te' | 'hi')}
                    className="w-full rounded-xl bg-slate-900/90 border border-slate-700 px-3 py-2 text-white focus:border-cyan-400 outline-none"
                  >
                    <option value="en">English</option>
                    <option value="te">Telugu (తెలుగు)</option>
                    <option value="hi">Hindi (हिन्दी)</option>
                  </select>
                </div>
              </div>

              {(regRole === 'supplier' || regRole === 'ngo') && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label htmlFor="auth-reg-org" className="block text-slate-300 mb-1">Organization Name</label>
                    <div className="relative">
                      <Building2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
                      <input
                        id="auth-reg-org"
                        type="text"
                        required
                        value={regOrgName}
                        onChange={(e) => setRegOrgName(e.target.value)}
                        placeholder="e.g., Hope Relief Foundation"
                        className="w-full rounded-xl bg-slate-900/90 border border-slate-700 pl-8 pr-3 py-2 text-white focus:border-cyan-400 outline-none"
                      />
                    </div>
                  </div>
                  <div>
                    <label htmlFor="auth-reg-region" className="block text-slate-300 mb-1">Region</label>
                    <input
                      id="auth-reg-region"
                      type="text"
                      value={regRegion}
                      onChange={(e) => setRegRegion(e.target.value)}
                      placeholder="State / District"
                      className="w-full rounded-xl bg-slate-900/90 border border-slate-700 px-3 py-2 text-white focus:border-cyan-400 outline-none"
                    />
                  </div>
                </div>
              )}

              {error && (
                <div className="text-xs text-rose-300 bg-rose-500/15 border border-rose-500/40 rounded-xl p-3">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 disabled:opacity-60 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-cyan-950/40 cursor-pointer"
              >
                {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                {loading ? 'Creating Account...' : 'Create Account & Sign In'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
};
