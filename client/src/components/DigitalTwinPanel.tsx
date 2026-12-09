import React, { useState } from 'react';
import { ArrowLeft, ArrowRight, Play, RotateCcw, Sparkles, Zap } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { apiFetch } from '../services/api';
import { AuthUser } from '../types';

const DEMO_STEPS = [
  { step: 1, title: 'Disaster Agent detects flood alert' },
  { step: 2, title: 'Emergency Agent triages SOS requests' },
  { step: 3, title: 'Affected villages mapped on OSM' },
  { step: 4, title: 'Inventory Agent locates supplies' },
  { step: 5, title: 'Route Agent finds safe detour' },
  { step: 6, title: 'Fleet Agent identifies vehicles' },
  { step: 7, title: 'Distribution Agent builds relief plan' },
  { step: 8, title: 'Central Command presents plan (HITL)' },
  { step: 9, title: 'Admin approves delivery orders' },
  { step: 10, title: 'Deliveries complete & report generated' },
];

const SIM_SCENARIOS = [
  { id: 'sudden_flood', label: 'Sudden Flooding Spike', desc: 'Escalates rainfall to 94.2 mm/hr & triggers Agent 1 alert' },
  { id: 'road_blockage', label: 'Major Road Blockage', desc: 'Blocks Prakasam Causeway; Agent 4 computes safe detour' },
  { id: 'warehouse_shortage', label: 'Warehouse Water Shortage', desc: 'Depletes Vijayawada water stock; Agent 3 flags shortage' },
  { id: 'vehicle_breakdown', label: 'Vehicle Breakdown', desc: 'Marks NDRF-TRK-01 down; Agent 5 assigns contingency' },
  { id: 'sos_surge', label: 'SOS Surge (+3 Critical)', desc: 'Injects 3 critical SOS calls; Agent 2 re-prioritizes' },
  { id: 'supplier_outage', label: 'Supplier Hub Cut Off', desc: 'Cuts off Vijayawada Reserve; Agent 6 reroutes to Guntur' },
] as const;

interface DigitalTwinPanelProps {
  user: AuthUser | null;
  onRefresh: () => void;
  onOpenAuth: () => void;
}

export const DigitalTwinPanel: React.FC<DigitalTwinPanelProps> = ({ user, onRefresh, onOpenAuth }) => {
  const isAuthorized = user && ['admin', 'responder'].includes(user.role);
  const [currentStep, setCurrentStep] = useState(0);
  const [stepLog, setStepLog] = useState<Array<{ step: number; title: string; summary: string }>>([]);
  const [loadingStep, setLoadingStep] = useState(false);

  const [selectedScenario, setSelectedScenario] = useState<typeof SIM_SCENARIOS[number]['id']>('sudden_flood');
  const [strategy, setStrategy] = useState<'priority_first' | 'nearest_first' | 'balanced'>('priority_first');
  const [simResult, setSimResult] = useState<{
    agentEffects: string[];
    comparison: Array<{
      strategy: string;
      ordersPlanned: number;
      projectedAvgEtaMin: number;
      vulnerabilityCoveragePct: number;
      resourceEquityIndex: number;
    }>;
  } | null>(null);
  const [simRunning, setSimRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const runDemoStep = async (stepNum: number) => {
    if (!isAuthorized) {
      onOpenAuth();
      return;
    }
    setLoadingStep(true);
    setError(null);
    try {
      const res = await apiFetch<{ step: number; title: string; summary: string }>(`/demo/step/${stepNum}`, {
        method: 'POST',
      });
      setCurrentStep(stepNum);
      setStepLog((prev) => [{ step: res.step, title: res.title, summary: res.summary }, ...prev]);
      onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoadingStep(false);
    }
  };

  const resetDemo = async () => {
    if (!isAuthorized) {
      onOpenAuth();
      return;
    }
    setLoadingStep(true);
    setError(null);
    try {
      await apiFetch('/demo/reset', { method: 'POST' });
      setCurrentStep(0);
      setStepLog([]);
      setSimResult(null);
      onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoadingStep(false);
    }
  };

  const runDigitalTwin = async () => {
    if (!isAuthorized) {
      onOpenAuth();
      return;
    }
    setSimRunning(true);
    setError(null);
    try {
      const res = await apiFetch<typeof simResult>('/simulation/run', {
        method: 'POST',
        body: JSON.stringify({ scenarioType: selectedScenario, strategy, applyToLiveDemoState: true }),
      });
      setSimResult(res);
      onRefresh();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSimRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      {!isAuthorized && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-200">
          <span>Sign in as <strong>Commander (Admin)</strong> or <strong>Responder</strong> to execute live simulations and the 10-step flood scenario.</span>
          <button
            type="button"
            onClick={onOpenAuth}
            className="px-3 py-1.5 rounded-lg bg-amber-500 text-slate-950 font-bold cursor-pointer"
          >
            Quick Demo Sign-In
          </button>
        </div>
      )}

      {error && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">{error}</div>}

      {/* 10-Step Hackathon Demonstration Wizard */}
      <div className="rounded-2xl border border-cyan-500/25 bg-[#0b152b] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="text-[11px] font-bold text-cyan-400 uppercase tracking-wider">Reproducible Demonstration Mode (Simulated Data)</div>
            <h3 className="text-lg font-bold text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-cyan-400" />
              10-Step Delta Flood Emergency Response Scenario
            </h3>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => runDemoStep(Math.max(1, currentStep - 1))}
              disabled={loadingStep || currentStep <= 1}
              title="Previous Demo Step"
              aria-label="Previous Demo Step"
              className="p-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-cyan-300 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => runDemoStep(currentStep < 10 ? currentStep + 1 : 1)}
              disabled={loadingStep}
              className="px-4 py-2 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              {loadingStep ? 'Running...' : currentStep < 10 ? `Run Step ${currentStep + 1}` : 'Restart Step 1'}
            </button>
            <button
              type="button"
              onClick={() => runDemoStep(currentStep < 10 ? currentStep + 1 : 1)}
              disabled={loadingStep}
              title="Next Demo Step"
              aria-label="Next Demo Step"
              className="p-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-cyan-300 cursor-pointer"
            >
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={resetDemo}
              disabled={loadingStep}
              className="px-3 py-2 rounded-lg border border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Baseline
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-5 gap-2">
          {DEMO_STEPS.map((s) => {
            const done = currentStep >= s.step;
            const active = currentStep === s.step;
            return (
              <button
                key={s.step}
                type="button"
                onClick={() => runDemoStep(s.step)}
                disabled={loadingStep}
                className={`text-left p-2.5 rounded-xl border text-xs transition cursor-pointer ${
                  active
                    ? 'bg-cyan-500/20 border-cyan-400 text-white'
                    : done
                    ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                    : 'bg-slate-900/70 border-slate-800 text-slate-400 hover:border-slate-600'
                }`}
              >
                <div className="font-bold text-[11px] text-cyan-300">STEP {s.step}</div>
                <div className="mt-0.5 leading-snug">{s.title}</div>
              </button>
            );
          })}
        </div>

        {stepLog.length > 0 && (
          <div className="space-y-2 max-h-48 overflow-y-auto pt-2 border-t border-slate-800">
            {stepLog.map((entry, idx) => (
              <div key={idx} className="rounded-lg bg-slate-900/80 border border-slate-800 p-3 text-xs">
                <span className="font-bold text-cyan-300">{entry.title}: </span>
                <span className="text-slate-200">{entry.summary}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Interactive Digital Twin Simulator */}
      <div className="rounded-2xl border border-slate-800 bg-[#0b152b] p-5 space-y-5">
        <div>
          <div className="text-[11px] font-bold text-purple-400 uppercase tracking-wider">Interactive Stress-Testing Environment</div>
          <h3 className="text-lg font-bold text-white flex items-center gap-2">
            <Zap className="w-5 h-5 text-purple-400" />
            Disaster Digital Twin & Strategy Comparison
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {SIM_SCENARIOS.map((sc) => (
            <button
              key={sc.id}
              type="button"
              onClick={() => setSelectedScenario(sc.id)}
              className={`text-left p-3.5 rounded-xl border transition cursor-pointer ${
                selectedScenario === sc.id
                  ? 'bg-purple-500/15 border-purple-400 text-white'
                  : 'bg-slate-900/70 border-slate-800 text-slate-300 hover:border-slate-600'
              }`}
            >
              <div className="font-semibold text-sm">{sc.label}</div>
              <div className="text-xs text-slate-400 mt-1">{sc.desc}</div>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-slate-800">
          <div className="flex items-center gap-2 text-xs">
            <span className="text-slate-400 font-medium">Primary Strategy:</span>
            {(['priority_first', 'nearest_first', 'balanced'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStrategy(st)}
                className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer ${
                  strategy === st
                    ? 'bg-cyan-600 border-cyan-500 text-white'
                    : 'bg-slate-900 border-slate-700 text-slate-300'
                }`}
              >
                {st.replace('_', ' ')}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={runDigitalTwin}
            disabled={simRunning}
            className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-500 hover:to-blue-500 text-white font-bold text-xs cursor-pointer"
          >
            {simRunning ? 'Simulating Digital Twin...' : 'Inject Scenario & Compare Strategies'}
          </button>
        </div>

        {simResult && (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-3 border-t border-slate-800">
            <div className="space-y-2">
              <h4 className="text-xs font-bold text-cyan-400 uppercase tracking-wider">Autonomous Agent Reactions (Simulated)</h4>
              {simResult.agentEffects.map((ef, idx) => (
                <div key={idx} className="p-3 rounded-lg bg-slate-900/80 border border-slate-800 text-xs text-slate-200">
                  {ef}
                </div>
              ))}
              <div className="space-y-2 pt-2">
                {simResult.comparison.map((c) => (
                  <div key={c.strategy} className="flex items-center justify-between p-2.5 rounded-lg bg-slate-900/60 border border-slate-800 text-xs">
                    <span className="font-semibold text-white uppercase">{c.strategy.replace('_', ' ')}</span>
                    <span className="text-slate-300">
                      ETA: <b>{c.projectedAvgEtaMin}m</b> • Vulnerability Coverage: <b>{c.vulnerabilityCoveragePct}%</b> • Equity: <b>{c.resourceEquityIndex}</b>
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="h-64 rounded-xl bg-slate-900/60 border border-slate-800 p-3">
              <div className="text-xs font-semibold text-slate-300 mb-2">Strategy Trade-off Comparison</div>
              <ResponsiveContainer width="100%" height="90%">
                <BarChart data={simResult.comparison}>
                  <XAxis dataKey="strategy" stroke="#94a3b8" fontSize={11} />
                  <YAxis stroke="#94a3b8" fontSize={11} />
                  <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: '12px' }} />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar dataKey="vulnerabilityCoveragePct" name="Vulnerability Coverage %" fill="#06b6d4" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="projectedAvgEtaMin" name="Avg ETA (min)" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
