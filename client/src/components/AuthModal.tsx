import React, { useState } from 'react';
import { Lock, ShieldCheck, X } from 'lucide-react';
import { apiFetch, setToken } from '../services/api';
import { AuthUser } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

const DEMO_ACCOUNTS = [
  { label: 'Commander (Admin)', email: 'admin@reliefai.demo', role: 'admin' },
  { label: 'Field Responder', email: 'responder@reliefai.demo', role: 'responder' },
  { label: 'MedCare Supplier', email: 'supplier@reliefai.demo', role: 'supplier' },
  { label: 'Seva NGO Hub', email: 'ngo@reliefai.demo', role: 'ngo' },
  { label: 'Citizen User', email: 'citizen@reliefai.demo', role: 'citizen' },
];

export const AuthModal: React.FC<AuthModalProps> = ({ isOpen, onClose, onAuthenticated }) => {
  const [email, setEmail] = useState('admin@reliefai.demo');
  const [password, setPassword] = useState('reliefai123');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleLogin = async (loginEmail = email, loginPass = password) => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ token: string; user: AuthUser }>('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email: loginEmail, password: loginPass }),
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

  return (
    <div className="fixed inset-0 z-[1000] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-[#0b152b] p-6 shadow-2xl space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-cyan-500/15 text-cyan-400">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">RELIEFAI Role Sign-In</h3>
              <p className="text-xs text-slate-400">Role-based access control for command & portals</p>
            </div>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold text-cyan-400 uppercase tracking-wider">Quick Demo Accounts (Password: reliefai123)</div>
          <div className="grid grid-cols-2 gap-2">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                disabled={loading}
                onClick={() => handleLogin(acc.email, 'reliefai123')}
                className="text-left px-3 py-2 rounded-lg border border-slate-700/80 bg-slate-900/70 hover:border-cyan-500/50 hover:bg-slate-800/80 transition text-xs cursor-pointer"
              >
                <div className="font-semibold text-slate-100">{acc.label}</div>
                <div className="text-[11px] text-slate-400 truncate">{acc.email}</div>
              </button>
            ))}
          </div>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleLogin();
          }}
          className="space-y-3 pt-2 border-t border-slate-800"
        >
          <div>
            <label className="block text-xs text-slate-400 mb-1">Email</label>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white focus:border-cyan-500 outline-none"
              required
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Password</label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-sm text-white focus:border-cyan-500 outline-none"
              required
            />
          </div>

          {error && <div className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-lg p-2.5">{error}</div>}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            {loading ? 'Authenticating...' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
};
