import React from 'react';
import {
  AlertTriangle,
  Boxes,
  CheckCircle2,
  Compass,
  Flame,
  MapPin,
  ShieldAlert,
  Truck,
  Users,
  XCircle,
} from 'lucide-react';
import {
  AgentActivity,
  DeliveryRoute,
  DisasterZone,
  EmergencyRequest,
  OverviewMetrics,
  ReliefOrder,
  Shelter,
  Vehicle,
  Warehouse,
} from '../../types';
import { DisasterMap } from '../DisasterMap';
import { XaiCard } from '../XaiCard';

interface OverviewSectionProps {
  metrics: OverviewMetrics;
  proposedOrders: ReliefOrder[];
  zones: DisasterZone[];
  shelters: Shelter[];
  warehouses: Warehouse[];
  requests: EmergencyRequest[];
  vehicles: Vehicle[];
  routes: DeliveryRoute[];
  activities: AgentActivity[];
  isCommander: boolean;
  onLaunchDemo: () => void;
  onOrderDecision: (orderId: string, approve: boolean) => void;
  onAgentDecision: (id: string, decision: 'approved' | 'overridden' | 'rejected') => void;
}

export const OverviewSection: React.FC<OverviewSectionProps> = ({
  metrics,
  proposedOrders,
  zones,
  shelters,
  warehouses,
  requests,
  vehicles,
  routes,
  activities,
  isCommander,
  onLaunchDemo,
  onOrderDecision,
  onAgentDecision,
}) => {
  const kpiCards = [
    { label: 'Active Emergencies', val: metrics.activeEmergencies, icon: Flame, color: 'text-rose-400' },
    { label: 'Critical SOS Requests', val: metrics.criticalSosRequests, icon: AlertTriangle, color: 'text-amber-400' },
    { label: 'Available Supplies (Units)', val: metrics.availableSupplies.toLocaleString(), icon: Boxes, color: 'text-cyan-400' },
    { label: 'Active Relief Vehicles', val: metrics.activeReliefVehicles, icon: Truck, color: 'text-blue-400' },
    { label: 'Pending Deliveries', val: metrics.pendingDeliveries, icon: Compass, color: 'text-purple-400' },
    { label: 'Completed Deliveries', val: metrics.completedDeliveries, icon: CheckCircle2, color: 'text-emerald-400' },
    { label: 'Affected Regions', val: metrics.affectedRegions, icon: MapPin, color: 'text-orange-400' },
    {
      label: 'Est. People Requiring Aid',
      val: metrics.estimatedPeopleRequiringAssistance.toLocaleString(),
      icon: Users,
      color: 'text-sky-300',
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-white">Emergency Operations Overview</h2>
          <p className="text-xs text-slate-400">
            Human-supervised autonomous coordination across 8 specialized AI agents
          </p>
        </div>
        <button
          type="button"
          onClick={onLaunchDemo}
          className="px-4 py-2 rounded-xl bg-purple-600/20 border border-purple-500/40 hover:bg-purple-600/30 text-purple-200 text-xs font-bold cursor-pointer"
        >
          Launch 10-Step Flood Demo & Digital Twin →
        </button>
      </div>

      {/* 8 Key Metric Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {kpiCards.map((m) => {
          const Icon = m.icon;
          return (
            <div key={m.label} className="kpi-3d-card rounded-xl border border-slate-800 bg-[#0b152b] p-4 flex items-center justify-between">
              <div>
                <div className="text-[11px] text-slate-400">{m.label}</div>
                <div className="text-2xl font-extrabold text-white mt-1">{m.val}</div>
              </div>
              <Icon className={`w-7 h-7 ${m.color} opacity-80`} aria-hidden="true" />
            </div>
          );
        })}
      </div>

      {/* Human-in-the-Loop Pending Approvals Queue */}
      <div className="rounded-2xl border border-amber-500/30 bg-[#0c162d] p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-amber-300 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4" aria-hidden="true" />
            Human-in-the-Loop Authorization Queue ({proposedOrders.length} Proposed Order(s))
          </h3>
          <span className="text-[11px] text-slate-400">
            AI agents propose plans; authorized human commanders must approve before dispatch.
          </span>
        </div>

        {proposedOrders.length === 0 ? (
          <div className="text-xs text-slate-400 py-2">
            No proposed orders awaiting authorization. Click <strong>Run 8-Agent Cycle</strong> to generate optimized relief allocations.
          </div>
        ) : (
          <div className="space-y-2.5">
            {proposedOrders.map((ord) => (
              <div
                key={ord.id}
                className="rounded-xl bg-slate-900/80 border border-slate-800 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="font-bold text-white">
                    <span className="font-mono text-cyan-300">{ord.tracking_code}</span> → {ord.destination_region} ({ord.people_count} people)
                  </div>
                  <div className="text-slate-300">
                    Source: <b>{ord.warehouse_name}</b> • Vehicle: <b>{ord.vehicle_call_sign || 'Assigning'}</b> • ETA: ~{ord.eta_minutes}m • Route:{' '}
                    <span className={ord.route_verification_status === 'verified_safe' ? 'text-emerald-400' : 'text-amber-400'}>
                      {ord.route_verification_status?.toUpperCase()}
                    </span>
                  </div>
                  <div className="text-slate-400">
                    Items: {ord.items.map((i) => `${i.quantity} ${i.unit} ${i.itemName}`).join(', ')}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onOrderDecision(ord.id, true)}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" /> Approve & Dispatch
                  </button>
                  <button
                    type="button"
                    onClick={() => onOrderDecision(ord.id, false)}
                    className="px-3 py-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-500 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" aria-hidden="true" /> Reject
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Map + Latest Explainable AI Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        <div className="space-y-2">
          <h3 className="text-sm font-bold text-white">Interactive Predictive Disaster & Logistics Map</h3>
          <DisasterMap
            zones={zones}
            shelters={shelters}
            warehouses={warehouses}
            requests={requests}
            vehicles={vehicles}
            routes={routes}
          />
        </div>
        <div className="space-y-3">
          <h3 className="text-sm font-bold text-white">Latest Explainable AI Decisions</h3>
          <div className="space-y-3 max-h-[430px] overflow-y-auto pr-1">
            {activities.slice(0, 4).map((act) => (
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
    </div>
  );
};
