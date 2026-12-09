import React from 'react';
import {
  AgentActivity,
  DeliveryRoute,
  DisasterZone,
  EmergencyEvent,
  EmergencyRequest,
  Shelter,
  Vehicle,
  Warehouse,
  WeatherAlert,
} from '../../types';
import { DisasterMap } from '../DisasterMap';
import { XaiCard } from '../XaiCard';
import { AGENTS_META } from './navigation';

interface MonitoringSectionProps {
  zones: DisasterZone[];
  shelters: Shelter[];
  warehouses: Warehouse[];
  requests: EmergencyRequest[];
  vehicles: Vehicle[];
  routes: DeliveryRoute[];
  weatherAlerts: WeatherAlert[];
  events: EmergencyEvent[];
  onRunAgent1: () => void;
}

export const MonitoringSection: React.FC<MonitoringSectionProps> = ({
  zones,
  shelters,
  warehouses,
  requests,
  vehicles,
  routes,
  weatherAlerts,
  events,
  onRunAgent1,
}) => (
  <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-xl font-bold text-white">Live Disaster & Predictive Mapping</h2>
        <p className="text-xs text-slate-400">
          Every geographical zone displays data confidence, observation timestamp, and simulated/live label
        </p>
      </div>
      <button
        type="button"
        onClick={onRunAgent1}
        className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer"
      >
        Run Agent 1 (Disaster Intelligence Scan)
      </button>
    </div>

    <DisasterMap
      zones={zones}
      shelters={shelters}
      warehouses={warehouses}
      requests={requests}
      vehicles={vehicles}
      routes={routes}
      heightClass="h-[480px]"
    />

    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <div className="rounded-2xl border border-slate-800 bg-[#0b152b] p-5 space-y-3">
        <h3 className="text-sm font-bold text-white">Weather & Hydrological Alerts</h3>
        {weatherAlerts.map((w) => (
          <div key={w.id} className="rounded-xl bg-slate-900/70 border border-slate-800 p-3.5 text-xs space-y-1">
            <div className="flex justify-between">
              <span className="font-bold text-white">{w.alert_type} — {w.region}</span>
              <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 font-bold uppercase text-[10px]">{w.severity}</span>
            </div>
            <div className="text-cyan-300">
              Rain: {w.rainfall_mm_hr} mm/hr • Wind: {w.wind_speed_kmh} km/h • River: {w.river_level_m ?? 'N/A'}m
            </div>
            <p className="text-slate-300">{w.summary}</p>
            <div className="text-[11px] text-slate-400">
              Source: {w.data_source} • Confidence: {Math.round(w.confidence * 100)}% • Issued: {new Date(w.issued_at).toLocaleString()}
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-slate-800 bg-[#0b152b] p-5 space-y-3">
        <h3 className="text-sm font-bold text-white">Active Events & Affected Zones</h3>
        {events.map((ev) => (
          <div key={ev.id} className="rounded-xl bg-slate-900/70 border border-slate-800 p-3.5 text-xs space-y-1">
            <div className="font-bold text-white">{ev.title}</div>
            <div className="text-slate-300">
              Region: {ev.region} • Est. Affected Population: {ev.estimated_affected_population.toLocaleString()}
            </div>
          </div>
        ))}
        <div className="space-y-2 pt-2">
          {zones.map((z) => (
            <div key={z.id} className="flex items-center justify-between rounded-lg bg-slate-900/50 border border-slate-800 p-2.5 text-xs">
              <div>
                <div className="font-semibold text-slate-100">{z.name}</div>
                <div className="text-[11px] text-slate-400">
                  {z.zone_type} • Confidence {Math.round(z.confidence * 100)}% • {new Date(z.observed_at).toLocaleTimeString()}
                </div>
              </div>
              <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 font-bold uppercase text-[10px]">
                {z.risk_level}
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  </div>
);

interface AgentsSectionProps {
  activities: AgentActivity[];
  orchestrating: boolean;
  isCommander: boolean;
  onRunOrchestration: () => void;
  onRunSingleAgent: (num: number) => void;
  onAgentDecision: (id: string, decision: 'approved' | 'overridden' | 'rejected') => void;
}

export const AgentsSection: React.FC<AgentsSectionProps> = ({
  activities,
  orchestrating,
  isCommander,
  onRunOrchestration,
  onRunSingleAgent,
  onAgentDecision,
}) => (
  <div className="space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-xl font-bold text-white">8-Agent Collaborative Intelligence Network</h2>
        <p className="text-xs text-slate-400">
          Trigger individual agents or execute the full Agent 8 Central Command synthesis
        </p>
      </div>
      <button
        type="button"
        onClick={onRunOrchestration}
        disabled={orchestrating}
        className="px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 text-white text-xs font-bold cursor-pointer"
      >
        {orchestrating ? 'Running All 8 Agents...' : 'Run Full 8-Agent Orchestration'}
      </button>
    </div>

    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
      {AGENTS_META.map((ag) => (
        <div key={ag.num} className="rounded-xl border border-slate-800 bg-[#0b152b] p-4 flex flex-col justify-between gap-3">
          <div>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300">
                AGENT {ag.num}
              </span>
              <span className="w-2 h-2 rounded-full bg-emerald-400" aria-hidden="true" />
            </div>
            <h3 className="font-bold text-sm text-white mt-2">{ag.name}</h3>
            <p className="text-xs text-slate-400 mt-0.5">{ag.role}</p>
          </div>
          <button
            type="button"
            onClick={() => onRunSingleAgent(ag.num)}
            className="w-full py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-cyan-300 text-xs font-semibold cursor-pointer"
          >
            Execute Agent {ag.num}
          </button>
        </div>
      ))}
    </div>

    <div className="space-y-3">
      <h3 className="text-sm font-bold text-white">Explainable AI Decision Stream ({activities.length})</h3>
      <div className="space-y-3">
        {activities.map((act) => (
          <XaiCard
            key={act.id}
            activity={act}
            canApprove={isCommander}
            onDecision={onAgentDecision}
          />
        ))}
      </div>
    </div>
  </div>
);
