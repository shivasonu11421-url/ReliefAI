import React from 'react';
import { HeartHandshake, Navigation, Search } from 'lucide-react';
import {
  DeliveryRoute,
  DisasterZone,
  EmergencyRequest,
  InventoryItem,
  Shelter,
  Supplier,
  Vehicle,
  Warehouse,
} from '../../types';
import { getSeverityBadgeClass } from '../../utils/html';
import { DisasterMap } from '../DisasterMap';
import { ROUTE_DESTINATION_COORDS } from './navigation';

interface SosSectionProps {
  requests: EmergencyRequest[];
  sosSearch: string;
  onSosSearchChange: (val: string) => void;
  sosSevFilter: string;
  onSosSevFilterChange: (val: string) => void;
  onRunAgent2: () => void;
  onVerifySos: (id: string, severity: 'critical' | 'high' | 'medium' | 'low') => void;
}

export const SosSection: React.FC<SosSectionProps> = ({
  requests,
  sosSearch,
  onSosSearchChange,
  sosSevFilter,
  onSosSevFilterChange,
  onRunAgent2,
  onVerifySos,
}) => (
  <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-xl font-bold text-white">Emergency SOS Triage Queue</h2>
        <p className="text-xs text-slate-400">
          AI-estimated severity is advisory only — authorized responders must verify or override priority.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" aria-hidden="true" />
          <input
            id="sos-search-input"
            type="text"
            aria-label="Search SOS requests by code, region, or description"
            value={sosSearch}
            onChange={(e) => onSosSearchChange(e.target.value)}
            placeholder="Search code or village..."
            className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
          />
        </div>
        <select
          id="sos-severity-filter"
          aria-label="Filter SOS requests by severity"
          value={sosSevFilter}
          onChange={(e) => onSosSevFilterChange(e.target.value)}
          className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
        >
          <option value="all">All Severities</option>
          <option value="critical">Critical</option>
          <option value="high">High</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
        <button
          type="button"
          onClick={onRunAgent2}
          className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer"
        >
          Run Agent 2 Deduplication
        </button>
      </div>
    </div>

    <div className="space-y-3">
      {requests.map((req) => {
        const effectiveSev = req.verified_severity || req.ai_severity;
        return (
          <div key={req.id} className="rounded-xl border border-slate-800 bg-[#0b152b] p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="font-mono font-bold text-cyan-300 text-sm">{req.tracking_code}</span>
                <span className="text-sm font-semibold text-white">{req.region}</span>
                <span className="text-xs text-slate-400">({req.requester_alias})</span>
                {req.offline_queued && (
                  <span className="text-[10px] px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">
                    SYNCED FROM OFFLINE
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs">
                <span className={`px-2.5 py-0.5 rounded-full font-bold uppercase text-[11px] ${getSeverityBadgeClass(effectiveSev)}`}>
                  {effectiveSev} {req.verified_severity ? '✓ Verified' : '(AI-Est.)'}
                </span>
                <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 uppercase text-[11px]">{req.status}</span>
              </div>
            </div>

            <p className="text-xs text-slate-200">{req.description}</p>
            {req.voice_transcript && (
              <div className="text-xs text-cyan-200 bg-slate-900/70 p-2 rounded-lg">
                Voice Transcript: "{req.voice_transcript}"
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800/80 text-xs">
              <div className="flex flex-wrap items-center gap-3 text-slate-400">
                <span>People: <b className="text-slate-200">{req.people_count}</b> (Vulnerable: <b className="text-rose-300">{req.vulnerable_count}</b>)</span>
                <span>Priority Score: <b className="text-cyan-300">{req.priority_score}</b></span>
                <span>Needs: <b className="text-slate-200">{req.requested_supplies.join(', ')}</b></span>
              </div>

              <div className="flex items-center gap-1.5">
                <span className="text-slate-400">Responder Override:</span>
                {(['critical', 'high', 'medium', 'low'] as const).map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => onVerifySos(req.id, lvl)}
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold border cursor-pointer ${
                      req.verified_severity === lvl
                        ? 'bg-cyan-600 border-cyan-400 text-white'
                        : 'bg-slate-900 border-slate-700 text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {lvl}
                  </button>
                ))}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  </div>
);

interface InventorySectionProps {
  inventory: InventoryItem[];
  invSearch: string;
  onInvSearchChange: (val: string) => void;
  onRunAgent3: () => void;
}

export const InventorySection: React.FC<InventorySectionProps> = ({
  inventory,
  invSearch,
  onInvSearchChange,
  onRunAgent3,
}) => (
  <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-xl font-bold text-white">Regional Emergency Supply Inventory</h2>
      <div className="flex items-center gap-2">
        <input
          id="inventory-filter-input"
          type="text"
          aria-label="Filter inventory by item, category, or warehouse"
          value={invSearch}
          onChange={(e) => onInvSearchChange(e.target.value)}
          placeholder="Filter item, category, warehouse..."
          className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
        />
        <button
          type="button"
          onClick={onRunAgent3}
          className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer"
        >
          Run Agent 3 Stock Audit
        </button>
      </div>
    </div>

    <div className="rounded-2xl border border-slate-800 bg-[#0b152b] overflow-x-auto">
      <table className="w-full text-left text-xs">
        <thead className="text-slate-400 border-b border-slate-800 bg-slate-900/50">
          <tr>
            <th className="p-3">Item</th>
            <th className="p-3">Category</th>
            <th className="p-3">Warehouse & Supplier</th>
            <th className="p-3">Unreserved Free</th>
            <th className="p-3">Reserved (Locked)</th>
            <th className="p-3">Health</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-800/70">
          {inventory.map((item) => {
            const free = item.quantity_available - item.quantity_reserved;
            const low = free <= item.reorder_threshold;
            return (
              <tr key={item.id} className="hover:bg-slate-900/40">
                <td className="p-3 font-semibold text-white">{item.item_name}</td>
                <td className="p-3 uppercase text-cyan-300">{item.category}</td>
                <td className="p-3">
                  <div>{item.warehouse_name}</div>
                  <div className="text-[11px] text-slate-400">{item.supplier_name}</div>
                </td>
                <td className="p-3 font-bold text-slate-100">{free} {item.unit}</td>
                <td className="p-3 text-amber-300">{item.quantity_reserved} {item.unit}</td>
                <td className="p-3">
                  <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${low ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'}`}>
                    {low ? 'LOW STOCK ALERT' : 'ADEQUATE'}
                  </span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  </div>
);

interface SuppliersSectionProps {
  suppliers: Supplier[];
  warehouses: Warehouse[];
  onOpenSupplierPortal: () => void;
}

export const SuppliersSection: React.FC<SuppliersSectionProps> = ({
  suppliers,
  warehouses,
  onOpenSupplierPortal,
}) => (
  <div className="space-y-5">
    <div className="flex items-center justify-between">
      <h2 className="text-xl font-bold text-white">Verified Suppliers, NGOs & Warehouses</h2>
      <button
        type="button"
        onClick={onOpenSupplierPortal}
        className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold cursor-pointer"
      >
        Open Supplier & NGO Self-Service Portal →
      </button>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
      {suppliers.map((s) => {
        const whs = warehouses.filter((w) => w.supplier_id === s.id);
        return (
          <div key={s.id} className="rounded-2xl border border-slate-800 bg-[#0b152b] p-5 space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-bold text-white flex items-center gap-2">
                  <HeartHandshake className="w-4 h-4 text-cyan-400" aria-hidden="true" />
                  {s.name}
                </h3>
                <div className="text-xs text-slate-400">{s.organization_name} • {s.region}</div>
              </div>
              <span className="px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 text-[11px] font-bold">
                Reliability: {Math.round(s.reliability_score * 100)}%
              </span>
            </div>
            <div className="space-y-1.5">
              {whs.map((w) => (
                <div key={w.id} className="rounded-lg bg-slate-900/70 border border-slate-800 p-2.5 text-xs flex justify-between">
                  <span className="text-slate-200">{w.name}</span>
                  <span className={`uppercase font-bold text-[10px] ${w.operational_status === 'operational' ? 'text-emerald-400' : 'text-rose-400'}`}>
                    {w.operational_status}
                  </span>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  </div>
);

interface FleetSectionProps {
  vehicles: Vehicle[];
  onRunAgent5: () => void;
  onVehicleStatus: (id: string, status: string) => void;
}

export const FleetSection: React.FC<FleetSectionProps> = ({
  vehicles,
  onRunAgent5,
  onVehicleStatus,
}) => (
  <div className="space-y-5">
    <div className="flex items-center justify-between">
      <h2 className="text-xl font-bold text-white">Emergency Fleet Coordination & Telemetry</h2>
      <button
        type="button"
        onClick={onRunAgent5}
        className="px-4 py-2 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer"
      >
        Run Agent 5 Fleet Readiness Check
      </button>
    </div>
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {vehicles.map((v) => (
        <div key={v.id} className="rounded-2xl border border-slate-800 bg-[#0b152b] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <span className="font-mono font-bold text-white">{v.call_sign}</span>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                v.status === 'breakdown'
                  ? 'bg-rose-500/20 text-rose-300'
                  : v.status === 'en_route'
                  ? 'bg-cyan-500/20 text-cyan-300'
                  : 'bg-emerald-500/20 text-emerald-300'
              }`}
            >
              {v.status}
            </span>
          </div>
          <div className="text-xs text-slate-300 space-y-1">
            <div>Type: <b>{v.vehicle_type}</b> • Capacity: <b>{v.capacity_kg} kg</b></div>
            <div>Crew: {v.driver_alias}</div>
            <div className="font-mono text-[11px] text-slate-400">
              Pos: {v.current_lat.toFixed(4)}, {v.current_lng.toFixed(4)}
            </div>
          </div>
          <div className="flex gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={() => onVehicleStatus(v.id, 'breakdown')}
              className="flex-1 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-semibold cursor-pointer"
            >
              Simulate Breakdown
            </button>
            <button
              type="button"
              onClick={() => onVehicleStatus(v.id, 'available')}
              className="flex-1 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-xs font-semibold cursor-pointer"
            >
              Set Available
            </button>
          </div>
        </div>
      ))}
    </div>
  </div>
);

export interface RouteCalculationView {
  distanceKm: number;
  estimatedMinutes: number;
  verificationStatus: string;
  nodeNames: string[];
  blockedSegments: string[];
  dataSource: string;
  isSimulated: boolean;
}

interface RoutesSectionProps {
  warehouses: Warehouse[];
  routeOrigin: string;
  onRouteOriginChange: (val: string) => void;
  routeDest: string;
  onRouteDestChange: (val: string) => void;
  blockedRoads: string[];
  onBlockedRoadsChange: (val: string[]) => void;
  onCalculateRoute: (e: React.FormEvent) => void;
  routeCalcResult: RouteCalculationView | null;
  zones: DisasterZone[];
  shelters: Shelter[];
  requests: EmergencyRequest[];
  vehicles: Vehicle[];
  routes: DeliveryRoute[];
}

export const RoutesSection: React.FC<RoutesSectionProps> = ({
  warehouses,
  routeOrigin,
  onRouteOriginChange,
  routeDest,
  onRouteDestChange,
  blockedRoads,
  onBlockedRoadsChange,
  onCalculateRoute,
  routeCalcResult,
  zones,
  shelters,
  requests,
  vehicles,
  routes,
}) => (
  <div className="space-y-6">
    <div>
      <h2 className="text-xl font-bold text-white">Dynamic Safe Route Optimization (Agent 4)</h2>
      <p className="text-xs text-slate-400">
        Safety Policy: Agent 4 avoids verified road blockages and NEVER marks an unverified route as safe.
      </p>
    </div>

    <form onSubmit={onCalculateRoute} className="rounded-2xl border border-slate-800 bg-[#0b152b] p-5 grid grid-cols-1 md:grid-cols-4 gap-4 items-end text-xs">
      <div>
        <label htmlFor="route-origin-select" className="block text-slate-400 mb-1">Origin Warehouse</label>
        <select
          id="route-origin-select"
          value={routeOrigin}
          onChange={(e) => onRouteOriginChange(e.target.value)}
          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white"
        >
          {warehouses.map((w) => (
            <option key={w.id} value={w.id}>{w.name}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="route-dest-select" className="block text-slate-400 mb-1">Emergency Destination</label>
        <select
          id="route-dest-select"
          value={routeDest}
          onChange={(e) => onRouteDestChange(e.target.value)}
          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white"
        >
          {Object.keys(ROUTE_DESTINATION_COORDS).map((dest) => (
            <option key={dest} value={dest}>{dest}</option>
          ))}
        </select>
      </div>
      <div>
        <label htmlFor="route-blocked-input" className="block text-slate-400 mb-1">Reported Blocked Roads</label>
        <input
          id="route-blocked-input"
          type="text"
          value={blockedRoads.join(', ')}
          onChange={(e) => onBlockedRoadsChange(e.target.value.split(',').map((s) => s.trim()).filter(Boolean))}
          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white"
        />
      </div>
      <button
        type="submit"
        className="py-2.5 px-4 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-600 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
      >
        <Navigation className="w-4 h-4" aria-hidden="true" /> Compute Safe Route
      </button>
    </form>

    {routeCalcResult && (
      <div className="rounded-xl border border-cyan-500/30 bg-[#0b152b] p-4 text-xs space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-bold text-white text-sm">
            Corridor: {routeCalcResult.nodeNames.join(' → ')}
          </span>
          <span
            className={`px-3 py-1 rounded-full font-bold uppercase ${
              routeCalcResult.verificationStatus === 'verified_safe'
                ? 'bg-emerald-500/20 text-emerald-300'
                : routeCalcResult.verificationStatus === 'caution_unverified'
                ? 'bg-amber-500/20 text-amber-300'
                : 'bg-rose-500/20 text-rose-300'
            }`}
          >
            {routeCalcResult.verificationStatus}
          </span>
        </div>
        <div className="text-slate-300">
          Distance: <b>{routeCalcResult.distanceKm} km</b> • Est. Time: <b>{routeCalcResult.estimatedMinutes} min</b> • Source:{' '}
          <b>{routeCalcResult.dataSource}</b>
        </div>
      </div>
    )}

    <DisasterMap
      zones={zones}
      shelters={shelters}
      warehouses={warehouses}
      requests={requests}
      vehicles={vehicles}
      routes={routes}
      heightClass="h-[420px]"
    />
  </div>
);
