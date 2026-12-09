import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { X } from 'lucide-react';
import { apiFetch, getToken, setToken } from './services/api';
import {
  AgentActivity,
  AuditLog,
  AuthUser,
  DeliveryRoute,
  DisasterZone,
  EmergencyEvent,
  EmergencyRequest,
  InventoryItem,
  NotificationRecord,
  OverviewMetrics,
  ReliefOrder,
  Shelter,
  Supplier,
  Vehicle,
  Warehouse,
  WeatherAlert,
} from './types';
import { ThreeDBackground } from './components/ThreeDBackground';
import { AuthModal } from './components/AuthModal';
import { CitizenPortal } from './pages/CitizenPortal';
import { SupplierPortal } from './pages/SupplierPortal';
import { DigitalTwinPanel } from './components/DigitalTwinPanel';
import { AnalyticsData, AnalyticsPanel } from './components/AnalyticsPanel';
import {
  DashboardSection,
  NAV_ITEMS,
  PortalMode,
  ROUTE_DESTINATION_COORDS,
} from './components/dashboard/navigation';
import { CommandHeader } from './components/dashboard/CommandHeader';
import { CommandSidebar } from './components/dashboard/CommandSidebar';
import { OverviewSection } from './components/dashboard/OverviewSection';
import { AgentsSection, MonitoringSection } from './components/dashboard/MonitoringAndAgentsSections';
import {
  FleetSection,
  InventorySection,
  RouteCalculationView,
  RoutesSection,
  SosSection,
  SuppliersSection,
} from './components/dashboard/LogisticsSections';
import { AdminSection, NotificationsSection } from './components/dashboard/GovernanceSections';
import { resolveWsUrl } from './utils/html';

const EMPTY_METRICS: OverviewMetrics = {
  activeEmergencies: 0,
  criticalSosRequests: 0,
  availableSupplies: 0,
  activeReliefVehicles: 0,
  pendingDeliveries: 0,
  completedDeliveries: 0,
  affectedRegions: 0,
  estimatedPeopleRequiringAssistance: 0,
};

export function App() {
  const [portal, setPortal] = useState<PortalMode>('command');
  const [section, setSection] = useState<DashboardSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [bg3D, setBg3D] = useState(true);
  const [stageTilt, setStageTilt] = useState({ rx: 0, ry: 0 });
  const [loading, setLoading] = useState(true);
  const [bannerMsg, setBannerMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Domain State
  const [modeLabel, setModeLabel] = useState('simulated_demo');
  const [metrics, setMetrics] = useState<OverviewMetrics | null>(null);
  const [events, setEvents] = useState<EmergencyEvent[]>([]);
  const [zones, setZones] = useState<DisasterZone[]>([]);
  const [weatherAlerts, setWeatherAlerts] = useState<WeatherAlert[]>([]);
  const [shelters, setShelters] = useState<Shelter[]>([]);
  const [routes, setRoutes] = useState<DeliveryRoute[]>([]);
  const [requests, setRequests] = useState<EmergencyRequest[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [orders, setOrders] = useState<ReliefOrder[]>([]);
  const [activities, setActivities] = useState<AgentActivity[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(null);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [useLiveExternal, setUseLiveExternal] = useState(false);

  // Filters & Interactive Controls
  const [sosSearch, setSosSearch] = useState('');
  const [sosSevFilter, setSosSevFilter] = useState<string>('all');
  const [invSearch, setInvSearch] = useState('');
  const [orchestrating, setOrchestrating] = useState(false);

  // Route Planner State
  const [routeOrigin, setRouteOrigin] = useState('wh_vja');
  const [routeDest, setRouteDest] = useState('Lanka Island Villages');
  const [blockedRoads, setBlockedRoads] = useState<string[]>([
    'Lanka Low-Level River Road',
    'Puligadda-Avanigadda Bridge',
  ]);
  const [routeCalcResult, setRouteCalcResult] = useState<RouteCalculationView | null>(null);

  // Notification Composer State
  const [notifForm, setNotifForm] = useState({
    title: '',
    message: '',
    language: 'te' as 'en' | 'te' | 'hi',
    recipientRole: 'citizen',
  });

  const refreshAll = useCallback(async () => {
    try {
      const [ov, sosRes, invRes, supRes, vehRes, ordRes, actRes, notRes, anaRes, setRes] = await Promise.all([
        apiFetch<{
          metrics: OverviewMetrics;
          mode: string;
          events: EmergencyEvent[];
          zones: DisasterZone[];
          weatherAlerts: WeatherAlert[];
          shelters: Shelter[];
          routes: DeliveryRoute[];
        }>('/overview'),
        apiFetch<{ requests: EmergencyRequest[] }>('/sos'),
        apiFetch<{ inventory: InventoryItem[] }>('/inventory'),
        apiFetch<{ suppliers: Supplier[]; warehouses: Warehouse[] }>('/suppliers'),
        apiFetch<{ vehicles: Vehicle[] }>('/vehicles'),
        apiFetch<{ orders: ReliefOrder[] }>('/orders'),
        apiFetch<{ activities: AgentActivity[] }>('/agents/activities'),
        apiFetch<{ notifications: NotificationRecord[] }>('/notifications'),
        apiFetch<AnalyticsData>('/analytics'),
        apiFetch<{ useLiveExternalApis: boolean }>('/settings'),
      ]);

      setMetrics(ov?.metrics ?? null);
      setModeLabel(ov?.mode || 'simulated_demo');
      setEvents(Array.isArray(ov?.events) ? ov.events : []);
      setZones(Array.isArray(ov?.zones) ? ov.zones : []);
      setWeatherAlerts(Array.isArray(ov?.weatherAlerts) ? ov.weatherAlerts : []);
      setShelters(Array.isArray(ov?.shelters) ? ov.shelters : []);
      setRoutes(Array.isArray(ov?.routes) ? ov.routes : []);
      setRequests(Array.isArray(sosRes?.requests) ? sosRes.requests : []);
      setInventory(Array.isArray(invRes?.inventory) ? invRes.inventory : []);
      setSuppliers(Array.isArray(supRes?.suppliers) ? supRes.suppliers : []);
      setWarehouses(Array.isArray(supRes?.warehouses) ? supRes.warehouses : []);
      setVehicles(Array.isArray(vehRes?.vehicles) ? vehRes.vehicles : []);
      setOrders(Array.isArray(ordRes?.orders) ? ordRes.orders : []);
      setActivities(Array.isArray(actRes?.activities) ? actRes.activities : []);
      setNotifications(Array.isArray(notRes?.notifications) ? notRes.notifications : []);
      setAnalytics(anaRes ?? null);
      setUseLiveExternal(Boolean(setRes?.useLiveExternalApis));
      setErrorMsg(null);

      if (getToken()) {
        try {
          const me = await apiFetch<{ user: AuthUser }>('/auth/me');
          setUser(me.user);
          if (['admin', 'responder'].includes(me.user.role)) {
            const aud = await apiFetch<{ logs: AuditLog[] }>('/audit-logs');
            setAuditLogs(aud.logs);
          }
        } catch {
          setToken(null);
          setUser(null);
        }
      }
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (portal === 'command' && e.altKey && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        e.preventDefault();
        const idx = NAV_ITEMS.findIndex((i) => i.id === section);
        const nextIdx =
          e.key === 'ArrowRight'
            ? (idx + 1) % NAV_ITEMS.length
            : (idx - 1 + NAV_ITEMS.length) % NAV_ITEMS.length;
        setSection(NAV_ITEMS[nextIdx].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [portal, section]);

  useEffect(() => {
    if (!bg3D) {
      setStageTilt({ rx: 0, ry: 0 });
      return;
    }
    const onMove = (e: MouseEvent) => {
      const nx = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
      const ny = (e.clientY / Math.max(1, window.innerHeight)) * 2 - 1;
      setStageTilt({
        rx: Number((-ny * 1.1).toFixed(2)),
        ry: Number((nx * 1.2).toFixed(2)),
      });
    };
    window.addEventListener('mousemove', onMove, { passive: true });
    return () => window.removeEventListener('mousemove', onMove);
  }, [bg3D]);

  useEffect(() => {
    const wsUrl = resolveWsUrl(
      import.meta.env.VITE_API_BASE_URL,
      window.location.protocol,
      window.location.host
    );
    let ws: WebSocket | null = null;
    try {
      ws = new WebSocket(wsUrl);
      ws.onopen = () => setWsConnected(true);
      ws.onclose = () => setWsConnected(false);
      ws.onmessage = () => {
        refreshAll();
      };
    } catch {
      setWsConnected(false);
    }
    return () => {
      ws?.close();
    };
  }, [refreshAll]);

  const isCommander = Boolean(user && ['admin', 'responder'].includes(user.role));

  const requireCommander = (): boolean => {
    if (!isCommander) {
      setAuthModalOpen(true);
      return false;
    }
    return true;
  };

  const handleRunOrchestration = async () => {
    if (!requireCommander()) return;
    setOrchestrating(true);
    setErrorMsg(null);
    setBannerMsg(null);
    try {
      const res = await apiFetch<{ summary: { proposedOrdersCreated: number; totalProposedAwaitingApproval: number } }>(
        '/agents/orchestrate',
        { method: 'POST', body: JSON.stringify({ strategy: 'priority_first', blockedSegments: blockedRoads }) }
      );
      setBannerMsg(
        `8-Agent Cycle Complete: ${res.summary.proposedOrdersCreated} new order(s) proposed (${res.summary.totalProposedAwaitingApproval} total awaiting Human Commander approval).`
      );
      await refreshAll();
    } catch (err) {
      setErrorMsg((err as Error).message);
    } finally {
      setOrchestrating(false);
    }
  };

  const handleRunSingleAgent = async (num: number) => {
    if (!requireCommander()) return;
    setErrorMsg(null);
    try {
      await apiFetch(`/agents/run/${num}`, { method: 'POST' });
      setBannerMsg(`Agent ${num} executed successfully and logged Explainable AI reasoning.`);
      await refreshAll();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleOrderDecision = async (orderId: string, approve: boolean) => {
    if (!requireCommander()) return;
    setErrorMsg(null);
    try {
      await apiFetch(`/orders/${orderId}/${approve ? 'approve' : 'reject'}`, { method: 'POST' });
      setBannerMsg(approve ? `Order ${orderId} approved and dispatched.` : `Order ${orderId} rejected and reserved stock released.`);
      await refreshAll();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleVerifySos = async (id: string, verifiedSeverity: 'critical' | 'high' | 'medium' | 'low') => {
    if (!requireCommander()) return;
    setErrorMsg(null);
    try {
      await apiFetch(`/sos/${id}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ verifiedSeverity, status: 'triaged' }),
      });
      setBannerMsg(`SOS request ${id} verified as ${verifiedSeverity.toUpperCase()} by responder.`);
      await refreshAll();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleVehicleStatus = async (id: string, status: string) => {
    if (!requireCommander()) return;
    setErrorMsg(null);
    try {
      const res = await apiFetch<{ agentRecommendation: string }>(`/vehicles/${id}/status`, {
        method: 'POST',
        body: JSON.stringify({ status }),
      });
      setBannerMsg(`Vehicle updated: ${res.agentRecommendation}`);
      await refreshAll();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleCalculateRoute = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const [destLat, destLng] = ROUTE_DESTINATION_COORDS[routeDest] || [16.462, 80.715];
    try {
      const res = await apiFetch<RouteCalculationView>('/routes/calculate', {
        method: 'POST',
        body: JSON.stringify({
          originWarehouseId: routeOrigin,
          destinationRegion: routeDest,
          destLat,
          destLng,
          blockedSegments: blockedRoads,
        }),
      });
      setRouteCalcResult(res);
      await refreshAll();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleAgentDecision = async (id: string, decision: 'approved' | 'overridden' | 'rejected') => {
    if (!requireCommander()) return;
    setErrorMsg(null);
    try {
      await apiFetch(`/agents/activities/${id}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision }),
      });
      await refreshAll();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleSendNotif = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireCommander()) return;
    setErrorMsg(null);
    try {
      await apiFetch('/notifications', {
        method: 'POST',
        body: JSON.stringify(notifForm),
      });
      setNotifForm({ ...notifForm, title: '', message: '' });
      setBannerMsg('Multilingual notification dispatched (SMS Preview & In-App).');
      await refreshAll();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleToggleLiveExternal = async () => {
    if (!user || user.role !== 'admin') {
      setAuthModalOpen(true);
      return;
    }
    setErrorMsg(null);
    try {
      const next = !useLiveExternal;
      await apiFetch('/settings', {
        method: 'PATCH',
        body: JSON.stringify({ useLiveExternalApis: next }),
      });
      setUseLiveExternal(next);
      setBannerMsg(
        next
          ? 'Enabled Live Open-Meteo Weather & OSRM Routing Adapters (fallbacks remain active if unreachable).'
          : 'Switched to 100% Deterministic Simulated Demonstration Mode.'
      );
      await refreshAll();
    } catch (err) {
      setErrorMsg((err as Error).message);
    }
  };

  const handleSignOut = async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // Best-effort logout audit
    }
    setToken(null);
    setUser(null);
    setAuditLogs([]);
    setBannerMsg('Signed out securely.');
  };

  const filteredRequests = useMemo(() => {
    const q = sosSearch.toLowerCase();
    return requests.filter((r) => {
      const sev = r.verified_severity || r.ai_severity;
      const matchesSev = sosSevFilter === 'all' || sev === sosSevFilter;
      const matchesSearch =
        !q ||
        r.tracking_code.toLowerCase().includes(q) ||
        r.region.toLowerCase().includes(q) ||
        r.description.toLowerCase().includes(q);
      return matchesSev && matchesSearch;
    });
  }, [requests, sosSevFilter, sosSearch]);

  const filteredInventory = useMemo(() => {
    const q = invSearch.toLowerCase();
    return inventory.filter(
      (i) =>
        !q ||
        i.item_name.toLowerCase().includes(q) ||
        i.warehouse_name.toLowerCase().includes(q) ||
        i.category.toLowerCase().includes(q)
    );
  }, [inventory, invSearch]);

  const proposedOrders = useMemo(() => orders.filter((o) => o.status === 'proposed'), [orders]);
  const activeSosCount = useMemo(
    () => requests.filter((r) => !['fulfilled', 'duplicate'].includes(r.status)).length,
    [requests]
  );

  const currentNavIdx = NAV_ITEMS.findIndex((i) => i.id === section);
  const stepSection = (dir: -1 | 1) => {
    const nextIdx = (currentNavIdx + dir + NAV_ITEMS.length) % NAV_ITEMS.length;
    setSection(NAV_ITEMS[nextIdx].id);
  };

  return (
    <div className={`relative min-h-screen bg-transparent text-slate-100 flex flex-col ${bg3D ? 'spatial-3d-active' : ''}`}>
      <ThreeDBackground enabled={bg3D} />

      <CommandHeader
        portal={portal}
        onSelectPortal={setPortal}
        currentSectionLabel={NAV_ITEMS[currentNavIdx]?.label || 'Overview'}
        onStepSection={stepSection}
        mobileMenuOpen={mobileMenuOpen}
        onToggleMobileMenu={() => setMobileMenuOpen((v) => !v)}
        modeLabel={modeLabel}
        wsConnected={wsConnected}
        bg3D={bg3D}
        onToggle3D={() => setBg3D((v) => !v)}
        user={user}
        onOpenAuth={() => setAuthModalOpen(true)}
        onSignOut={handleSignOut}
      />

      {/* 3D Spatial Workspace Stage (kept below header & modals) */}
      <div
        className="relative z-10 flex-1 flex flex-col transition-transform duration-300 ease-out"
        style={
          bg3D
            ? {
                transform: `perspective(1800px) rotateX(${stageTilt.rx}deg) rotateY(${stageTilt.ry}deg)`,
              }
            : undefined
        }
      >
        {portal === 'citizen' ? (
          <main className="flex-1">
            <CitizenPortal onSosSubmitted={refreshAll} />
          </main>
        ) : portal === 'supplier' ? (
          <main className="flex-1">
            <SupplierPortal
              user={user}
              inventory={inventory}
              orders={orders}
              suppliers={suppliers}
              warehouses={warehouses}
              onRefresh={refreshAll}
              onOpenAuth={() => setAuthModalOpen(true)}
            />
          </main>
        ) : (
          <div className="flex-1 flex max-w-[1600px] w-full mx-auto">
            <CommandSidebar
              section={section}
              onSelectSection={(next) => {
                setSection(next);
                setMobileMenuOpen(false);
              }}
              mobileMenuOpen={mobileMenuOpen}
              activeSosCount={activeSosCount}
              orchestrating={orchestrating}
              onRunOrchestration={handleRunOrchestration}
            />

            <main className="flex-1 p-4 md:p-6 space-y-6 overflow-x-hidden">
              {bannerMsg && (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-3 text-xs text-cyan-200 flex items-center justify-between"
                >
                  <span>{bannerMsg}</span>
                  <button
                    type="button"
                    aria-label="Dismiss notification banner"
                    onClick={() => setBannerMsg(null)}
                    className="text-cyan-300 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}
              {errorMsg && (
                <div
                  role="alert"
                  aria-live="assertive"
                  className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200 flex items-center justify-between"
                >
                  <span>{errorMsg}</span>
                  <button
                    type="button"
                    aria-label="Dismiss error banner"
                    onClick={() => setErrorMsg(null)}
                    className="text-rose-300 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {loading ? (
                <div className="p-12 text-center text-sm text-slate-400">Loading RELIEFAI Command Telemetry...</div>
              ) : (
                <>
                  {section === 'overview' && (
                    <OverviewSection
                      metrics={metrics || EMPTY_METRICS}
                      proposedOrders={proposedOrders}
                      zones={zones}
                      shelters={shelters}
                      warehouses={warehouses}
                      requests={requests}
                      vehicles={vehicles}
                      routes={routes}
                      activities={activities}
                      isCommander={isCommander}
                      onLaunchDemo={() => setSection('simulation')}
                      onOrderDecision={handleOrderDecision}
                      onAgentDecision={handleAgentDecision}
                    />
                  )}
                  {section === 'monitoring' && (
                    <MonitoringSection
                      zones={zones}
                      shelters={shelters}
                      warehouses={warehouses}
                      requests={requests}
                      vehicles={vehicles}
                      routes={routes}
                      weatherAlerts={weatherAlerts}
                      events={events}
                      onRunAgent1={() => handleRunSingleAgent(1)}
                    />
                  )}
                  {section === 'agents' && (
                    <AgentsSection
                      activities={activities}
                      orchestrating={orchestrating}
                      isCommander={isCommander}
                      onRunOrchestration={handleRunOrchestration}
                      onRunSingleAgent={handleRunSingleAgent}
                      onAgentDecision={handleAgentDecision}
                    />
                  )}
                  {section === 'sos' && (
                    <SosSection
                      requests={filteredRequests}
                      sosSearch={sosSearch}
                      onSosSearchChange={setSosSearch}
                      sosSevFilter={sosSevFilter}
                      onSosSevFilterChange={setSosSevFilter}
                      onRunAgent2={() => handleRunSingleAgent(2)}
                      onVerifySos={handleVerifySos}
                    />
                  )}
                  {section === 'inventory' && (
                    <InventorySection
                      inventory={filteredInventory}
                      invSearch={invSearch}
                      onInvSearchChange={setInvSearch}
                      onRunAgent3={() => handleRunSingleAgent(3)}
                    />
                  )}
                  {section === 'suppliers' && (
                    <SuppliersSection
                      suppliers={suppliers}
                      warehouses={warehouses}
                      onOpenSupplierPortal={() => setPortal('supplier')}
                    />
                  )}
                  {section === 'fleet' && (
                    <FleetSection
                      vehicles={vehicles}
                      onRunAgent5={() => handleRunSingleAgent(5)}
                      onVehicleStatus={handleVehicleStatus}
                    />
                  )}
                  {section === 'routes' && (
                    <RoutesSection
                      warehouses={warehouses}
                      routeOrigin={routeOrigin}
                      onRouteOriginChange={setRouteOrigin}
                      routeDest={routeDest}
                      onRouteDestChange={setRouteDest}
                      blockedRoads={blockedRoads}
                      onBlockedRoadsChange={setBlockedRoads}
                      onCalculateRoute={handleCalculateRoute}
                      routeCalcResult={routeCalcResult}
                      zones={zones}
                      shelters={shelters}
                      requests={requests}
                      vehicles={vehicles}
                      routes={routes}
                    />
                  )}
                  {section === 'simulation' && (
                    <DigitalTwinPanel
                      user={user}
                      onRefresh={refreshAll}
                      onOpenAuth={() => setAuthModalOpen(true)}
                    />
                  )}
                  {section === 'notifications' && (
                    <NotificationsSection
                      notifForm={notifForm}
                      onNotifFormChange={setNotifForm}
                      onSendNotif={handleSendNotif}
                      notifications={notifications}
                    />
                  )}
                  {section === 'analytics' && (
                    <div className="space-y-4">
                      <h2 className="text-xl font-bold text-white">Disaster Response Analytics & Impact Reports</h2>
                      <AnalyticsPanel data={analytics} />
                    </div>
                  )}
                  {section === 'admin' && (
                    <AdminSection
                      useLiveExternal={useLiveExternal}
                      onToggleLiveExternal={handleToggleLiveExternal}
                      isCommander={isCommander}
                      auditLogs={auditLogs}
                    />
                  )}
                </>
              )}
            </main>
          </div>
        )}
      </div>

      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={(u) => {
          setUser(u);
          setErrorMsg(null);
          setBannerMsg(`Signed in as ${u.name} (${u.role.toUpperCase()}).`);
          refreshAll();
        }}
      />
    </div>
  );
}

export default App;
