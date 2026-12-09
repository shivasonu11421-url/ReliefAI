import React from 'react';
import { ArrowLeft, ArrowRight, Box, Lock, LogOut, Menu, Radio, ShieldCheck, X } from 'lucide-react';
import { AuthUser } from '../../types';
import { NAV_ITEMS, PortalMode } from './navigation';

interface CommandHeaderProps {
  portal: PortalMode;
  onSelectPortal: (portal: PortalMode) => void;
  currentSectionLabel: string;
  onStepSection: (dir: -1 | 1) => void;
  mobileMenuOpen: boolean;
  onToggleMobileMenu: () => void;
  modeLabel: string;
  wsConnected: boolean;
  bg3D: boolean;
  onToggle3D: () => void;
  user: AuthUser | null;
  onOpenAuth: () => void;
  onSignOut: () => void;
}

export const CommandHeader: React.FC<CommandHeaderProps> = ({
  portal,
  onSelectPortal,
  currentSectionLabel,
  onStepSection,
  mobileMenuOpen,
  onToggleMobileMenu,
  modeLabel,
  wsConnected,
  bg3D,
  onToggle3D,
  user,
  onOpenAuth,
  onSignOut,
}) => {
  return (
    <header className="sticky top-0 z-[800] border-b border-cyan-500/20 bg-[#060e22]/75 backdrop-blur-xl px-4 py-2.5 shadow-lg shadow-slate-950/40">
      <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleMobileMenu}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            aria-expanded={mobileMenuOpen}
            className="lg:hidden p-1.5 rounded-lg border border-slate-700 text-slate-300 cursor-pointer"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
            <Radio className="w-5 h-5 text-white" aria-hidden="true" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base md:text-lg font-extrabold tracking-tight text-white">RELIEFAI</h1>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                  modeLabel === 'live_external_enabled'
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                }`}
              >
                {modeLabel === 'live_external_enabled' ? 'HYBRID LIVE APIs' : 'SIMULATED DEMO MODE'}
              </span>
              <span className="hidden sm:inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-slate-900 border border-slate-700 text-slate-300">
                <span className={`w-1.5 h-1.5 rounded-full ${wsConnected ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'}`} />
                {wsConnected ? 'WS LIVE' : 'POLLING'}
              </span>
            </div>
            <p className="text-[11px] text-cyan-300/80 hidden sm:block">
              One Network. Multiple AI Agents. Faster Relief. More Lives Saved.
            </p>
          </div>
        </div>

        {/* Portal Switcher */}
        <nav aria-label="Portal Switcher" className="flex items-center gap-1 bg-slate-900/90 p-1 rounded-xl border border-slate-800 text-xs font-semibold">
          <button
            type="button"
            onClick={() => onSelectPortal('command')}
            aria-pressed={portal === 'command'}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
              portal === 'command' ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            Command Center
          </button>
          <button
            type="button"
            onClick={() => onSelectPortal('citizen')}
            aria-pressed={portal === 'citizen'}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
              portal === 'citizen' ? 'bg-rose-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            Citizen SOS App
          </button>
          <button
            type="button"
            onClick={() => onSelectPortal('supplier')}
            aria-pressed={portal === 'supplier'}
            className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
              portal === 'supplier' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white'
            }`}
          >
            Supplier & NGO Portal
          </button>
        </nav>

        {/* Auth & 3D Backdrop Controls */}
        <div className="flex items-center gap-2">
          {portal === 'command' && (
            <div className="hidden md:flex items-center gap-1 bg-slate-900/80 border border-slate-700/80 rounded-xl p-0.5">
              <button
                type="button"
                onClick={() => onStepSection(-1)}
                title="Previous Screen (Alt + Left Arrow)"
                aria-label={`Previous Screen (${NAV_ITEMS.length} total)`}
                className="p-1.5 rounded-lg hover:bg-cyan-500/20 text-slate-300 hover:text-cyan-300 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-semibold text-cyan-200 px-1.5 max-w-[130px] truncate">
                {currentSectionLabel}
              </span>
              <button
                type="button"
                onClick={() => onStepSection(1)}
                title="Next Screen (Alt + Right Arrow)"
                aria-label="Next Screen"
                className="p-1.5 rounded-lg hover:bg-cyan-500/20 text-slate-300 hover:text-cyan-300 cursor-pointer"
              >
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          <button
            type="button"
            onClick={onToggle3D}
            aria-pressed={bg3D}
            title="Toggle 3D Tactical Background"
            className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition ${
              bg3D ? 'bg-purple-500/20 border-purple-400/40 text-purple-200' : 'bg-slate-900 border-slate-700 text-slate-400'
            }`}
          >
            <Box className="w-3.5 h-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">{bg3D ? '3D Mode' : '2D Mode'}</span>
          </button>
          {user ? (
            <div className="flex items-center gap-2 bg-slate-900/90 border border-emerald-500/30 rounded-xl px-3 py-1.5 text-xs">
              <button
                type="button"
                onClick={onOpenAuth}
                title="Switch Account / Role"
                className="flex items-center gap-2 text-left hover:opacity-85 cursor-pointer"
              >
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
                <div>
                  <div className="font-semibold text-white leading-none">{user.name}</div>
                  <div className="text-[10px] text-cyan-400 uppercase">{user.role} • Switch</div>
                </div>
              </button>
              <button
                type="button"
                onClick={onSignOut}
                title="Sign out"
                aria-label="Sign out"
                className="ml-1 p-1 rounded-md text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onOpenAuth}
              className="px-3.5 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" /> Role Sign-In
            </button>
          )}
        </div>
      </div>
    </header>
  );
};
