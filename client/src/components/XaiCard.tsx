import React from 'react';
import { Bot, CheckCircle2, Clock, Database, AlertTriangle, ShieldAlert, XCircle } from 'lucide-react';
import { AgentActivity } from '../types';

interface XaiCardProps {
  activity: AgentActivity;
  canApprove?: boolean;
  onDecision?: (id: string, decision: 'approved' | 'overridden' | 'rejected') => void;
}

export const XaiCard: React.FC<XaiCardProps> = ({ activity, canApprove, onDecision }) => {
  const confPct = Math.round(activity.confidence * 100);
  const badgeColor =
    activity.approvalStatus === 'approved'
      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
      : activity.approvalStatus === 'pending'
      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
      : activity.approvalStatus === 'rejected'
      ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
      : 'bg-cyan-500/10 text-cyan-300 border-cyan-500/20';

  return (
    <div className="rounded-xl border border-slate-800 bg-[#0b152b]/90 p-4 space-y-3 hover:border-cyan-500/30 transition-colors">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <span className="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 text-xs font-bold flex items-center justify-center">
            A{activity.agentNumber}
          </span>
          <div>
            <h4 className="text-sm font-semibold text-slate-100 flex items-center gap-2">
              <Bot className="w-3.5 h-3.5 text-cyan-400" />
              {activity.agentName}
            </h4>
            <span className="text-[11px] text-slate-400 uppercase tracking-wider">{activity.actionType.replace(/_/g, ' ')}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {activity.isSimulated && (
            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
              SIMULATED
            </span>
          )}
          <span className={`text-[11px] font-medium px-2.5 py-0.5 rounded-full border ${badgeColor}`}>
            Confidence: {confPct}%
          </span>
        </div>
      </div>

      <div className="bg-slate-900/70 rounded-lg p-3 border border-slate-800/80">
        <div className="text-[11px] font-semibold text-cyan-400 uppercase tracking-wider mb-1">Recommendation</div>
        <p className="text-sm text-slate-100 leading-relaxed">{activity.recommendation}</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div className="space-y-1">
          <div className="text-slate-400 font-medium">Why Recommended (Rationale)</div>
          <p className="text-slate-300 leading-relaxed">{activity.rationale}</p>
        </div>
        <div className="space-y-1.5">
          <div className="text-slate-400 font-medium flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5 text-blue-400" /> Data Considered & Freshness
          </div>
          <div className="flex flex-wrap gap-1">
            {activity.dataConsidered.map((d, idx) => (
              <span key={idx} className="px-2 py-0.5 rounded bg-slate-800/90 text-slate-300 text-[11px] border border-slate-700/60">
                {d}
              </span>
            ))}
          </div>
          <div className="text-[11px] text-slate-400 flex items-center gap-1">
            <Clock className="w-3 h-3" /> {activity.dataFreshness}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80 text-xs">
        <div className="flex items-start gap-1.5 text-amber-300/90 max-w-2xl">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          <span><strong>Limitations:</strong> {activity.limitations}</span>
        </div>

        <div className="flex items-center gap-2">
          {activity.requiresHumanApproval ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300 bg-amber-500/10 border border-amber-500/30 px-2.5 py-1 rounded-md">
              <ShieldAlert className="w-3.5 h-3.5" />
              Approval: {activity.approvalStatus.toUpperCase()}
            </span>
          ) : (
            <span className="text-[11px] text-slate-400">Advisory Only</span>
          )}

          {canApprove && activity.requiresHumanApproval && activity.approvalStatus === 'pending' && onDecision && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => onDecision(activity.id, 'approved')}
                className="px-2.5 py-1 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Approve
              </button>
              <button
                type="button"
                onClick={() => onDecision(activity.id, 'rejected')}
                className="px-2.5 py-1 rounded-md bg-rose-600/80 hover:bg-rose-500 text-white font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                <XCircle className="w-3.5 h-3.5" aria-hidden="true" /> Reject
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
