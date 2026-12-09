import React from 'react';
import { Download, Info } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from 'recharts';

export interface AnalyticsData {
  disclaimer: string;
  kpis: {
    avgResponseTimeMinutes: number;
    supplyDistributionEfficiencyPct: number;
    deliveryCompletionRatePct: number;
    inventoryUtilizationPct: number;
    unfulfilledEmergencyRequests: number;
    vehicleUtilizationPct: number;
    estimatedPeopleReached: number;
  };
  regionalRequirements: Array<{ region: string; request_count: number; total_people: number }>;
  categoryBreakdown: Array<{ category: string; available: number; reserved: number }>;
}

export const AnalyticsPanel: React.FC<{ data: AnalyticsData | null }> = ({ data }) => {
  if (!data) {
    return <div className="p-8 text-center text-sm text-slate-400">Loading analytics report...</div>;
  }

  const downloadJsonReport = () => {
    const blob = new Blob([JSON.stringify({ generatedAt: new Date().toISOString(), ...data }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `reliefai-impact-report-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const kpiCards = [
    { label: 'Avg Response ETA', value: `${data.kpis.avgResponseTimeMinutes} min` },
    { label: 'Distribution Efficiency (Est.)', value: `${data.kpis.supplyDistributionEfficiencyPct}%` },
    { label: 'Delivery Completion Rate', value: `${data.kpis.deliveryCompletionRatePct}%` },
    { label: 'Inventory Utilization', value: `${data.kpis.inventoryUtilizationPct}%` },
    { label: 'Unfulfilled SOS Requests', value: String(data.kpis.unfulfilledEmergencyRequests) },
    { label: 'Vehicle Utilization', value: `${data.kpis.vehicleUtilizationPct}%` },
    { label: 'Est. People Reached (Simulated)', value: String(data.kpis.estimatedPeopleReached) },
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs text-amber-200">
        <span className="flex items-center gap-2">
          <Info className="w-4 h-4 shrink-0" />
          {data.disclaimer}
        </span>
        <button
          type="button"
          onClick={downloadJsonReport}
          className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" /> Export Report (JSON)
        </button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-3">
        {kpiCards.map((c) => (
          <div key={c.label} className="rounded-xl border border-slate-800 bg-[#0b152b] p-3.5">
            <div className="text-[11px] text-slate-400">{c.label}</div>
            <div className="text-xl font-extrabold text-cyan-300 mt-1">{c.value}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border border-slate-800 bg-[#0b152b] p-5 h-80">
          <h4 className="text-sm font-bold text-white mb-3">Regional Emergency Demand (People Requiring Relief)</h4>
          <ResponsiveContainer width="100%" height="88%">
            <BarChart data={data.regionalRequirements}>
              <XAxis dataKey="region" stroke="#94a3b8" fontSize={10} />
              <YAxis stroke="#94a3b8" fontSize={11} />
              <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: '12px' }} />
              <Bar dataKey="total_people" name="People" fill="#38bdf8" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#0b152b] p-5 h-80">
          <h4 className="text-sm font-bold text-white mb-3">Supply Inventory: Available vs Reserved by Category</h4>
          <ResponsiveContainer width="100%" height="88%">
            <BarChart data={data.categoryBreakdown}>
              <XAxis dataKey="category" stroke="#94a3b8" fontSize={11} />
              <YAxis stroke="#94a3b8" fontSize={11} />
              <Tooltip contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155', fontSize: '12px' }} />
              <Legend wrapperStyle={{ fontSize: '11px' }} />
              <Bar dataKey="available" name="Available" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              <Bar dataKey="reserved" name="Reserved" fill="#f59e0b" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
};
