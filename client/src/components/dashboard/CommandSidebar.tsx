import React from 'react';
import { Play } from 'lucide-react';
import { DashboardSection, NAV_ITEMS } from './navigation';

interface CommandSidebarProps {
  section: DashboardSection;
  onSelectSection: (section: DashboardSection) => void;
  mobileMenuOpen: boolean;
  activeSosCount: number;
  orchestrating: boolean;
  onRunOrchestration: () => void;
}

export const CommandSidebar: React.FC<CommandSidebarProps> = ({
  section,
  onSelectSection,
  mobileMenuOpen,
  activeSosCount,
  orchestrating,
  onRunOrchestration,
}) => {
  return (
    <aside
      aria-label="Command Center Sections"
      className={`${
        mobileMenuOpen ? 'block fixed inset-y-14 left-0 z-40 w-64 bg-[#070f23]/85 backdrop-blur-xl' : 'hidden'
      } lg:block w-64 shrink-0 border-r border-cyan-500/10 bg-[#060e22]/30 backdrop-blur-md p-3 space-y-1`}
    >
      <nav aria-label="Dashboard Navigation" className="space-y-1">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = section === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                active
                  ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900/70 border border-transparent'
              }`}
            >
              <span className="flex items-center gap-2.5">
                <Icon className={`w-4 h-4 ${active ? 'text-cyan-400' : 'text-slate-400'}`} aria-hidden="true" />
                {item.label}
              </span>
              {item.id === 'sos' && (
                <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px]">
                  {activeSosCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="pt-4 mt-4 border-t border-slate-800">
        <button
          type="button"
          onClick={onRunOrchestration}
          disabled={orchestrating}
          className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 disabled:opacity-60 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-cyan-900/30 cursor-pointer"
        >
          <Play className="w-3.5 h-3.5" aria-hidden="true" />
          {orchestrating ? 'Running 8 Agents...' : 'Run 8-Agent Cycle'}
        </button>
      </div>
    </aside>
  );
};
