import React from 'react';
import { FileText } from 'lucide-react';
import { isSupabaseConfigured } from '../../services/supabase';
import { AuditLog, NotificationRecord } from '../../types';

interface NotificationFormState {
  title: string;
  message: string;
  language: 'en' | 'te' | 'hi';
  recipientRole: string;
}

interface NotificationsSectionProps {
  notifForm: NotificationFormState;
  onNotifFormChange: (next: NotificationFormState) => void;
  onSendNotif: (e: React.FormEvent) => void;
  notifications: NotificationRecord[];
}

export const NotificationsSection: React.FC<NotificationsSectionProps> = ({
  notifForm,
  onNotifFormChange,
  onSendNotif,
  notifications,
}) => (
  <div className="space-y-6">
    <h2 className="text-xl font-bold text-white">Multilingual Notifications & SMS Dispatch Center</h2>

    <form onSubmit={onSendNotif} className="rounded-2xl border border-slate-800 bg-[#0b152b] p-5 grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
      <div>
        <label htmlFor="notif-lang-select" className="block text-slate-400 mb-1">Language</label>
        <select
          id="notif-lang-select"
          value={notifForm.language}
          onChange={(e) => onNotifFormChange({ ...notifForm, language: e.target.value as 'en' | 'te' | 'hi' })}
          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white"
        >
          <option value="en">English (EN)</option>
          <option value="te">Telugu (తెలుగు)</option>
          <option value="hi">Hindi (हिन्दी)</option>
        </select>
      </div>
      <div>
        <label htmlFor="notif-audience-select" className="block text-slate-400 mb-1">Audience</label>
        <select
          id="notif-audience-select"
          value={notifForm.recipientRole}
          onChange={(e) => onNotifFormChange({ ...notifForm, recipientRole: e.target.value })}
          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white"
        >
          <option value="citizen">Citizens</option>
          <option value="supplier">Suppliers & NGOs</option>
          <option value="responder">Responders</option>
          <option value="all">All Network</option>
        </select>
      </div>
      <div className="md:col-span-2">
        <label htmlFor="notif-title-input" className="block text-slate-400 mb-1">Alert Title</label>
        <input
          id="notif-title-input"
          type="text"
          required
          value={notifForm.title}
          onChange={(e) => onNotifFormChange({ ...notifForm, title: e.target.value })}
          placeholder="e.g., అత్యవసర వరద హెచ్చరిక"
          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white"
        />
      </div>
      <div className="md:col-span-3">
        <label htmlFor="notif-message-input" className="sr-only">Alert Message</label>
        <input
          id="notif-message-input"
          type="text"
          required
          value={notifForm.message}
          onChange={(e) => onNotifFormChange({ ...notifForm, message: e.target.value })}
          placeholder="Enter alert message (auto-generates <=160 char SMS fallback payload)..."
          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white"
        />
      </div>
      <button
        type="submit"
        className="py-2 px-4 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold cursor-pointer"
      >
        Send via Agent 7
      </button>
    </form>

    <div className="space-y-2.5">
      {notifications.map((n) => (
        <div key={n.id} className="rounded-xl border border-slate-800 bg-[#0b152b] p-4 text-xs space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-bold text-white text-sm">{n.title}</span>
            <div className="flex gap-2">
              <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 uppercase font-semibold">{n.language}</span>
              <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-300 uppercase">{n.recipient_role}</span>
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 uppercase">{n.status}</span>
            </div>
          </div>
          <p className="text-slate-200">{n.message}</p>
          {n.sms_payload && (
            <div className="font-mono text-[11px] text-amber-300 bg-slate-900/70 p-2 rounded">
              SMS Payload: {n.sms_payload}
            </div>
          )}
        </div>
      ))}
    </div>
  </div>
);

interface AdminSectionProps {
  useLiveExternal: boolean;
  onToggleLiveExternal: () => void;
  isCommander: boolean;
  auditLogs: AuditLog[];
}

export const AdminSection: React.FC<AdminSectionProps> = ({
  useLiveExternal,
  onToggleLiveExternal,
  isCommander,
  auditLogs,
}) => (
  <div className="space-y-6">
    <h2 className="text-xl font-bold text-white">Administration, External Adapters & Audit Trail</h2>

    <div className="rounded-2xl border border-slate-800 bg-[#0b152b] p-5 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h3 className="text-sm font-bold text-white">External Weather, Routing & Supabase Integration</h3>
        <p className="text-xs text-slate-400 mt-1">
          Currently running in <strong>{useLiveExternal ? 'Hybrid Live Open-Meteo & OSRM Mode' : 'Deterministic Simulated Demonstration Mode'}</strong>.
          Supabase Client: <strong>{isSupabaseConfigured ? 'Configured' : 'Not configured (SQLite local/API mode)'}</strong>.
          Simulated telemetry is always explicitly labeled and never presented as live data.
        </p>
      </div>
      <button
        type="button"
        onClick={onToggleLiveExternal}
        className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
          useLiveExternal ? 'bg-emerald-600 text-white' : 'bg-slate-800 border border-slate-700 text-cyan-300'
        }`}
      >
        {useLiveExternal ? 'Switch to Simulated Mode' : 'Enable Live Open-Meteo & OSRM'}
      </button>
    </div>

    <div className="rounded-2xl border border-slate-800 bg-[#0b152b] p-5 space-y-3">
      <h3 className="text-sm font-bold text-white flex items-center gap-2">
        <FileText className="w-4 h-4 text-cyan-400" aria-hidden="true" />
        Immutable Command Audit Logs ({auditLogs.length})
      </h3>
      {!isCommander ? (
        <div className="text-xs text-slate-400 py-4">
          Sign in as an authorized Administrator or Responder to inspect security audit logs.
        </div>
      ) : (
        <div className="space-y-2 max-h-96 overflow-y-auto">
          {auditLogs.map((log) => (
            <div key={log.id} className="rounded-lg bg-slate-900/70 border border-slate-800 p-3 text-xs flex flex-wrap justify-between gap-2">
              <div>
                <span className="font-bold text-cyan-300">{log.action}</span>{' '}
                <span className="text-slate-300">on {log.target_type}:{log.target_id}</span>
                <div className="text-[11px] text-slate-400 font-mono mt-0.5">{JSON.stringify(log.details)}</div>
              </div>
              <div className="text-right text-[11px] text-slate-400">
                <div>Role: {log.actor_role}</div>
                <div>{new Date(log.created_at).toLocaleString()}</div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  </div>
);
