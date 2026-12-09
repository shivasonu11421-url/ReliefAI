import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Bell,
  Bot,
  Box,
  Boxes,
  Building2,
  CheckCircle2,
  CloudRain,
  Compass,
  Cpu,
  FileText,
  Flame,
  HeartHandshake,
  LayoutDashboard,
  Lock,
  LogOut,
  MapPin,
  Menu,
  Navigation,
  Play,
  Radio,
  Route,
  Search,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Truck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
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
import { DisasterMap } from './components/DisasterMap';
import { ThreeDBackground } from './components/ThreeDBackground';
import { XaiCard } from './components/XaiCard';
import { AuthModal } from './components/AuthModal';
import { CitizenPortal } from './pages/CitizenPortal';
import { SupplierPortal } from './pages/SupplierPortal';
import { DigitalTwinPanel } from './components/DigitalTwinPanel';
import { AnalyticsData, AnalyticsPanel } from './components/AnalyticsPanel';

type PortalMode = 'command' | 'citizen' | 'supplier';

type DashboardSection =
  | 'overview'
  | 'monitoring'
  | 'agents'
  | 'sos'
  | 'inventory'
  | 'suppliers'
  | 'fleet'
  | 'routes'
  | 'simulation'
  | 'notifications'
  | 'analytics'
  | 'admin';

const NAV_ITEMS: Array<{ id: DashboardSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { id: 'overview', label: 'Emergency Overview', icon: LayoutDashboard },
  { id: 'monitoring', label: 'Live Disaster Monitoring', icon: CloudRain },
  { id: 'agents', label: 'AI Agent Command Center', icon: Bot },
  { id: 'sos', label: 'Emergency SOS Requests', icon: AlertTriangle },
  { id: 'inventory', label: 'Supply Inventory', icon: Boxes },
  { id: 'suppliers', label: 'Supplier Network', icon: Building2 },
  { id: 'fleet', label: 'Fleet Tracking', icon: Truck },
  { id: 'routes', label: 'Smart Route Optimization', icon: Route },
  { id: 'simulation', label: 'Disaster Simulation', icon: Cpu },
  { id: 'notifications', label: 'Notifications Center', icon: Bell },
  { id: 'analytics', label: 'Analytics and Reports', icon: BarChart3 },
  { id: 'admin', label: 'Administration & Settings', icon: Settings },
];

const AGENTS_META = [
  { num: 1, name: 'Disaster Intelligence Agent', role: 'Weather, Flood Alerts & Risk Prediction' },
  { num: 2, name: 'Emergency Request Agent', role: 'SOS Triage, NLP & Duplicate Detection' },
  { num: 3, name: 'Smart Inventory Agent', role: 'Stock Tracking & Shortage Detection' },
  { num: 4, name: 'Intelligent Route Agent', role: 'Safe Corridor & Detour Optimization' },
  { num: 5, name: 'Fleet Coordination Agent', role: 'Vehicle Readiness & Breakdown Recovery' },
  { num: 6, name: 'Relief Distribution Agent', role: 'Fair Allocation & Reservation Locking' },
  { num: 7, name: 'Communication Agent', role: 'Multilingual EN/TE/HI & SMS Payloads' },
  { num: 8, name: 'Central Command Agent', role: 'Multi-Agent Synthesis & HITL Approval' },
];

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

  // Filters & interactive controls
  const [sosSearch, setSosSearch] = useState('');
  const [sosSevFilter, setSosSevFilter] = useState<string>('all');
  const [invSearch, setInvSearch] = useState('');
  const [orchestrating, setOrchestrating] = useState(false);

  // Route planner state
  const [routeOrigin, setRouteOrigin] = useState('wh_vja');
  const [routeDest, setRouteDest] = useState('Lanka Island Villages');
  const [blockedRoads, setBlockedRoads] = useState<string[]>([
    'Lanka Low-Level River Road',
    'Puligadda-Avanigadda Bridge',
  ]);
  const [routeCalcResult, setRouteCalcResult] = useState<{
    distanceKm: number;
    estimatedMinutes: number;
    verificationStatus: string;
    nodeNames: string[];
    blockedSegments: string[];
    dataSource: string;
    isSimulated: boolean;
  } | null>(null);

  // Notification composer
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

  // Subtle 3D spatial stage tilt tracking cursor + arrow key section navigation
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

  // WebSocket Live Stream (works both locally via Vite proxy and cross-origin when VITE_API_BASE_URL is set)
  useEffect(() => {
    const apiBase = import.meta.env.VITE_API_BASE_URL;
    let wsUrl: string;
    if (apiBase && /^https?:\/\//i.test(apiBase)) {
      const u = new URL(apiBase);
      const wsProto = u.protocol === 'https:' ? 'wss:' : 'ws:';
      wsUrl = `${wsProto}//${u.host}/ws`;
    } else {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      wsUrl = `${protocol}//${window.location.host}/ws`;
    }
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

  const requireCommander = () => {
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
    const destMap: Record<string, [number, number]> = {
      'Lanka Island Villages': [16.462, 80.715],
      'Avanigadda Delta Sector': [16.096, 80.864],
      'Kondapalli Riverbank': [16.6188, 80.531],
      'Tenali Canal Lowlands': [16.244, 80.641],
      'Mumbai Relief Sector': [19.076, 72.8777],
      'Chennai Coastal Sector': [13.0827, 80.2707],
      'Guwahati Floodplain': [26.1445, 91.7362],
      'Bhubaneswar Cyclone Belt': [20.2961, 85.8245],
      'Hyderabad Staging Hub': [17.385, 78.4867],
    };
    const [destLat, destLng] = destMap[routeDest] || [16.462, 80.715];
    try {
      const res = await apiFetch<typeof routeCalcResult>('/routes/calculate', {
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
    await apiFetch(`/agents/activities/${id}/decision`, {
      method: 'POST',
      body: JSON.stringify({ decision }),
    });
    await refreshAll();
  };

  const handleSendNotif = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!requireCommander()) return;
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

  const filteredRequests = useMemo(() => {
    return requests.filter((r) => {
      const sev = r.verified_severity || r.ai_severity;
      const matchesSev = sosSevFilter === 'all' || sev === sosSevFilter;
      const q = sosSearch.toLowerCase();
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

  const proposedOrders = orders.filter((o) => o.status === 'proposed');
  const displayMetrics: OverviewMetrics = metrics || {
    activeEmergencies: 0,
    criticalSosRequests: 0,
    availableSupplies: 0,
    activeReliefVehicles: 0,
    pendingDeliveries: 0,
    completedDeliveries: 0,
    affectedRegions: 0,
    estimatedPeopleRequiringAssistance: 0,
  };
  const currentNavIdx = NAV_ITEMS.findIndex((i) => i.id === section);
  const stepSection = (dir: -1 | 1) => {
    const nextIdx = (currentNavIdx + dir + NAV_ITEMS.length) % NAV_ITEMS.length;
    setSection(NAV_ITEMS[nextIdx].id);
  };

  return (
    <div className={`relative min-h-screen bg-transparent text-slate-100 flex flex-col ${bg3D ? 'spatial-3d-active' : ''}`}>
      <ThreeDBackground enabled={bg3D} />

      {/* Top Global Command Header (outside 3D perspective/transform so sticky & clicks work 100%) */}
      <header className="sticky top-0 z-[800] border-b border-cyan-500/20 bg-[#060e22]/75 backdrop-blur-xl px-4 py-2.5 shadow-lg shadow-slate-950/40">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="lg:hidden p-1.5 rounded-lg border border-slate-700 text-slate-300"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/20">
              <Radio className="w-5 h-5 text-white" />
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
          <div className="flex items-center gap-1 bg-slate-900/90 p-1 rounded-xl border border-slate-800 text-xs font-semibold">
            <button
              onClick={() => setPortal('command')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                portal === 'command' ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Command Center
            </button>
            <button
              onClick={() => setPortal('citizen')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                portal === 'citizen' ? 'bg-rose-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Citizen SOS App
            </button>
            <button
              onClick={() => setPortal('supplier')}
              className={`px-3 py-1.5 rounded-lg transition cursor-pointer ${
                portal === 'supplier' ? 'bg-indigo-600 text-white' : 'text-slate-300 hover:text-white'
              }`}
            >
              Supplier & NGO Portal
            </button>
          </div>

          {/* Auth & 3D Backdrop Controls */}
          <div className="flex items-center gap-2">
            {portal === 'command' && (
              <div className="hidden md:flex items-center gap-1 bg-slate-900/80 border border-slate-700/80 rounded-xl p-0.5">
                <button
                  type="button"
                  onClick={() => stepSection(-1)}
                  title="Previous Screen (Alt + Left Arrow)"
                  aria-label="Previous Screen"
                  className="p-1.5 rounded-lg hover:bg-cyan-500/20 text-slate-300 hover:text-cyan-300 cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
                <span className="text-[11px] font-semibold text-cyan-200 px-1.5 max-w-[130px] truncate">
                  {NAV_ITEMS[currentNavIdx]?.label}
                </span>
                <button
                  type="button"
                  onClick={() => stepSection(1)}
                  title="Next Screen (Alt + Right Arrow)"
                  aria-label="Next Screen"
                  className="p-1.5 rounded-lg hover:bg-cyan-500/20 text-slate-300 hover:text-cyan-300 cursor-pointer"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
            <button
              onClick={() => setBg3D((v) => !v)}
              title="Toggle 3D Tactical Background"
              className={`px-2.5 py-1.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition ${
                bg3D
                  ? 'bg-purple-500/20 border-purple-400/40 text-purple-200'
                  : 'bg-slate-900 border-slate-700 text-slate-400'
              }`}
            >
              <Box className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{bg3D ? '3D Mode' : '2D Mode'}</span>
            </button>
            {user ? (
              <div className="flex items-center gap-2 bg-slate-900/90 border border-emerald-500/30 rounded-xl px-3 py-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => setAuthModalOpen(true)}
                  title="Switch Account / Role"
                  className="flex items-center gap-2 text-left hover:opacity-85 cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                  <div>
                    <div className="font-semibold text-white leading-none">{user.name}</div>
                    <div className="text-[10px] text-cyan-400 uppercase">{user.role} • Switch</div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await apiFetch('/auth/logout', { method: 'POST' });
                    } catch {
                      // best effort logout audit
                    }
                    setToken(null);
                    setUser(null);
                    setAuditLogs([]);
                    setBannerMsg('Signed out securely.');
                  }}
                  title="Sign out"
                  aria-label="Sign out"
                  className="ml-1 p-1 rounded-md text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                onClick={() => setAuthModalOpen(true)}
                className="px-3.5 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" /> Role Sign-In
              </button>
            )}
          </div>
        </div>
      </header>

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
      {/* Portal Views */}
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
        /* Command Center Layout */
        <div className="flex-1 flex max-w-[1600px] w-full mx-auto">
          {/* Sidebar */}
          <aside
            className={`${
              mobileMenuOpen ? 'block fixed inset-y-14 left-0 z-40 w-64 bg-[#070f23]/85 backdrop-blur-xl' : 'hidden'
            } lg:block w-64 shrink-0 border-r border-cyan-500/10 bg-[#060e22]/30 backdrop-blur-md p-3 space-y-1`}
          >
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setSection(item.id);
                    setMobileMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                    active
                      ? 'bg-cyan-500/15 text-cyan-300 border border-cyan-500/30'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-900/70 border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className={`w-4 h-4 ${active ? 'text-cyan-400' : 'text-slate-400'}`} />
                    {item.label}
                  </span>
                  {item.id === 'sos' && (
                    <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px]">
                      {requests.filter((r) => !['fulfilled', 'duplicate'].includes(r.status)).length}
                    </span>
                  )}
                </button>
              );
            })}

            <div className="pt-4 mt-4 border-t border-slate-800">
              <button
                onClick={handleRunOrchestration}
                disabled={orchestrating}
                className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-600 hover:from-blue-500 hover:to-cyan-500 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-lg shadow-cyan-900/30 cursor-pointer"
              >
                <Play className="w-3.5 h-3.5" />
                {orchestrating ? 'Running 8 Agents...' : 'Run 8-Agent Cycle'}
              </button>
            </div>
          </aside>

          {/* Main Workspace */}
          <main className="flex-1 p-4 md:p-6 space-y-6 overflow-x-hidden">
            {bannerMsg && (
              <div className="rounded-xl border border-cyan-500/40 bg-cyan-500/10 px-4 py-3 text-xs text-cyan-200 flex items-center justify-between">
                <span>{bannerMsg}</span>
                <button onClick={() => setBannerMsg(null)} className="text-cyan-300 hover:text-white cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
            {errorMsg && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200 flex items-center justify-between">
                <span>{errorMsg}</span>
                <button onClick={() => setErrorMsg(null)} className="text-rose-300 hover:text-white cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {loading ? (
              <div className="p-12 text-center text-sm text-slate-400">Loading RELIEFAI Command Telemetry...</div>
            ) : (
              <>
                {/* 1. EMERGENCY OVERVIEW */}
                {section === 'overview' && (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-xl font-bold text-white">Emergency Operations Overview</h2>
                        <p className="text-xs text-slate-400">
                          Human-supervised autonomous coordination across 8 specialized AI agents
                        </p>
                      </div>
                      <button
                        onClick={() => setSection('simulation')}
                        className="px-4 py-2 rounded-xl bg-purple-600/20 border border-purple-500/40 hover:bg-purple-600/30 text-purple-200 text-xs font-bold cursor-pointer"
                      >
                        Launch 10-Step Flood Demo & Digital Twin →
                      </button>
                    </div>

                    {/* 8 Key Metric Cards */}
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                      {[
                        { label: 'Active Emergencies', val: displayMetrics.activeEmergencies, icon: Flame, color: 'text-rose-400' },
                        { label: 'Critical SOS Requests', val: displayMetrics.criticalSosRequests, icon: AlertTriangle, color: 'text-amber-400' },
                        { label: 'Available Supplies (Units)', val: displayMetrics.availableSupplies.toLocaleString(), icon: Boxes, color: 'text-cyan-400' },
                        { label: 'Active Relief Vehicles', val: displayMetrics.activeReliefVehicles, icon: Truck, color: 'text-blue-400' },
                        { label: 'Pending Deliveries', val: displayMetrics.pendingDeliveries, icon: Compass, color: 'text-purple-400' },
                        { label: 'Completed Deliveries', val: displayMetrics.completedDeliveries, icon: CheckCircle2, color: 'text-emerald-400' },
                        { label: 'Affected Regions', val: displayMetrics.affectedRegions, icon: MapPin, color: 'text-orange-400' },
                        { label: 'Est. People Requiring Aid', val: displayMetrics.estimatedPeopleRequiringAssistance.toLocaleString(), icon: Users, color: 'text-sky-300' },
                      ].map((m) => {
                        const Icon = m.icon;
                        return (
                          <div key={m.label} className="kpi-3d-card rounded-xl border border-slate-800 bg-[#0b152b] p-4 flex items-center justify-between">
                            <div>
                              <div className="text-[11px] text-slate-400">{m.label}</div>
                              <div className="text-2xl font-extrabold text-white mt-1">{m.val}</div>
                            </div>
                            <Icon className={`w-7 h-7 ${m.color} opacity-80`} />
                          </div>
                        );
                      })}
                    </div>

                    {/* Human-in-the-Loop Pending Approvals Queue */}
                    <div className="rounded-2xl border border-amber-500/30 bg-[#0c162d] p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-bold text-amber-300 flex items-center gap-2">
                          <ShieldAlert className="w-4 h-4" />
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
                                  onClick={() => handleOrderDecision(ord.id, true)}
                                  className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" /> Approve & Dispatch
                                </button>
                                <button
                                  onClick={() => handleOrderDecision(ord.id, false)}
                                  className="px-3 py-1.5 rounded-lg bg-rose-600/80 hover:bg-rose-500 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" /> Reject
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
                              onDecision={handleAgentDecision}
                            />
                          ))}
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* 2. LIVE DISASTER MONITORING */}
                {section === 'monitoring' && (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-xl font-bold text-white">Live Disaster & Predictive Mapping</h2>
                        <p className="text-xs text-slate-400">
                          Every geographical zone displays data confidence, observation timestamp, and simulated/live label
                        </p>
                      </div>
                      <button
                        onClick={() => handleRunSingleAgent(1)}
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
                )}

                {/* 3. AI AGENT COMMAND CENTER */}
                {section === 'agents' && (
                  <div className="space-y-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h2 className="text-xl font-bold text-white">8-Agent Collaborative Intelligence Network</h2>
                        <p className="text-xs text-slate-400">
                          Trigger individual agents or execute the full Agent 8 Central Command synthesis
                        </p>
                      </div>
                      <button
                        onClick={handleRunOrchestration}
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
                              <span className="w-2 h-2 rounded-full bg-emerald-400" />
                            </div>
                            <h4 className="font-bold text-sm text-white mt-2">{ag.name}</h4>
                            <p className="text-xs text-slate-400 mt-0.5">{ag.role}</p>
                          </div>
                          <button
                            onClick={() => handleRunSingleAgent(ag.num)}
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
                            onDecision={handleAgentDecision}
                          />
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* 4. EMERGENCY SOS REQUESTS */}
                {section === 'sos' && (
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
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                          <input
                            type="text"
                            value={sosSearch}
                            onChange={(e) => setSosSearch(e.target.value)}
                            placeholder="Search code or village..."
                            className="pl-8 pr-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
                          />
                        </div>
                        <select
                          value={sosSevFilter}
                          onChange={(e) => setSosSevFilter(e.target.value)}
                          className="rounded-lg bg-slate-900 border border-slate-700 px-3 py-1.5 text-xs text-white"
                        >
                          <option value="all">All Severities</option>
                          <option value="critical">Critical</option>
                          <option value="high">High</option>
                          <option value="medium">Medium</option>
                          <option value="low">Low</option>
                        </select>
                        <button
                          onClick={() => handleRunSingleAgent(2)}
                          className="px-3 py-1.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer"
                        >
                          Run Agent 2 Deduplication
                        </button>
                      </div>
                    </div>

                    <div className="space-y-3">
                      {filteredRequests.map((req) => {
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
                                <span
                                  className={`px-2.5 py-0.5 rounded-full font-bold uppercase text-[11px] ${
                                    effectiveSev === 'critical'
                                      ? 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                                      : effectiveSev === 'high'
                                      ? 'bg-orange-500/20 text-orange-300'
                                      : 'bg-yellow-500/20 text-yellow-300'
                                  }`}
                                >
                                  {effectiveSev} {req.verified_severity ? '✓ Verified' : '(AI-Est.)'}
                                </span>
                                <span className="px-2 py-0.5 rounded bg-slate-800 text-slate-200 uppercase text-[11px]">
                                  {req.status}
                                </span>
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
                                    onClick={() => handleVerifySos(req.id, lvl)}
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
                )}

                {/* 5. SUPPLY INVENTORY */}
                {section === 'inventory' && (
                  <div className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <h2 className="text-xl font-bold text-white">Regional Emergency Supply Inventory</h2>
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={invSearch}
                          onChange={(e) => setInvSearch(e.target.value)}
                          placeholder="Filter item, category, warehouse..."
                          className="px-3 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white"
                        />
                        <button
                          onClick={() => handleRunSingleAgent(3)}
                          className="px-3 py-1.5 rounded-lg bg-cyan-600 text-white text-xs font-bold cursor-pointer"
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
                          {filteredInventory.map((item) => {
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
                                  <span
                                    className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                      low ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'
                                    }`}
                                  >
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
                )}

                {/* 6. SUPPLIER NETWORK */}
                {section === 'suppliers' && (
                  <div className="space-y-5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xl font-bold text-white">Verified Suppliers, NGOs & Warehouses</h2>
                      <button
                        onClick={() => setPortal('supplier')}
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
                                  <HeartHandshake className="w-4 h-4 text-cyan-400" />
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
                                  <span
                                    className={`uppercase font-bold text-[10px] ${
                                      w.operational_status === 'operational' ? 'text-emerald-400' : 'text-rose-400'
                                    }`}
                                  >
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
                )}

                {/* 7. FLEET TRACKING */}
                {section === 'fleet' && (
                  <div className="space-y-5">
                    <div className="flex items-center justify-between">
                      <h2 className="text-xl font-bold text-white">Emergency Fleet Coordination & Telemetry</h2>
                      <button
                        onClick={() => handleRunSingleAgent(5)}
                        className="px-4 py-2 rounded-xl bg-cyan-600 text-white text-xs font-bold cursor-pointer"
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
                              onClick={() => handleVehicleStatus(v.id, 'breakdown')}
                              className="flex-1 py-1.5 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-semibold cursor-pointer"
                            >
                              Simulate Breakdown
                            </button>
                            <button
                              onClick={() => handleVehicleStatus(v.id, 'available')}
                              className="flex-1 py-1.5 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 text-xs font-semibold cursor-pointer"
                            >
                              Set Available
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* 8. SMART ROUTE OPTIMIZATION */}
                {section === 'routes' && (
                  <div className="space-y-6">
                    <div>
                      <h2 className="text-xl font-bold text-white">Dynamic Safe Route Optimization (Agent 4)</h2>
                      <p className="text-xs text-slate-400">
                        Safety Policy: Agent 4 avoids verified road blockages and NEVER marks an unverified route as safe.
                      </p>
                    </div>

                    <form onSubmit={handleCalculateRoute} className="rounded-2xl border border-slate-800 bg-[#0b152b] p-5 grid grid-cols-1 md:grid-cols-4 gap-4 items-end text-xs">
                      <div>
                        <label className="block text-slate-400 mb-1">Origin Warehouse</label>
                        <select
                          value={routeOrigin}
                          onChange={(e) => setRouteOrigin(e.target.value)}
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white"
                        >
                          {warehouses.map((w) => (
                            <option key={w.id} value={w.id}>{w.name}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1">Emergency Destination</label>
                        <select
                          value={routeDest}
                          onChange={(e) => setRouteDest(e.target.value)}
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white"
                        >
                          <option value="Lanka Island Villages">Lanka Island Villages</option>
                          <option value="Avanigadda Delta Sector">Avanigadda Delta Sector</option>
                          <option value="Kondapalli Riverbank">Kondapalli Riverbank</option>
                          <option value="Tenali Canal Lowlands">Tenali Canal Lowlands</option>
                          <option value="Mumbai Relief Sector">Mumbai Relief Sector</option>
                          <option value="Chennai Coastal Sector">Chennai Coastal Sector</option>
                          <option value="Guwahati Floodplain">Guwahati Floodplain</option>
                          <option value="Bhubaneswar Cyclone Belt">Bhubaneswar Cyclone Belt</option>
                          <option value="Hyderabad Staging Hub">Hyderabad Staging Hub</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1">Reported Blocked Roads</label>
                        <input
                          type="text"
                          value={blockedRoads.join(', ')}
                          onChange={(e) => setBlockedRoads(e.target.value.split(',').map((s) => s.trim()).filter(Boolean))}
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white"
                        />
                      </div>
                      <button
                        type="submit"
                        className="py-2.5 px-4 rounded-lg bg-gradient-to-r from-blue-600 to-cyan-600 text-white font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Navigation className="w-4 h-4" /> Compute Safe Route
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
                )}

                {/* 9. DISASTER SIMULATION */}
                {section === 'simulation' && (
                  <DigitalTwinPanel
                    user={user}
                    onRefresh={refreshAll}
                    onOpenAuth={() => setAuthModalOpen(true)}
                  />
                )}

                {/* 10. NOTIFICATIONS CENTER */}
                {section === 'notifications' && (
                  <div className="space-y-6">
                    <h2 className="text-xl font-bold text-white">Multilingual Notifications & SMS Dispatch Center</h2>

                    <form onSubmit={handleSendNotif} className="rounded-2xl border border-slate-800 bg-[#0b152b] p-5 grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
                      <div>
                        <label className="block text-slate-400 mb-1">Language</label>
                        <select
                          value={notifForm.language}
                          onChange={(e) => setNotifForm({ ...notifForm, language: e.target.value as 'en' | 'te' | 'hi' })}
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white"
                        >
                          <option value="en">English (EN)</option>
                          <option value="te">Telugu (తెలుగు)</option>
                          <option value="hi">Hindi (हिन्दी)</option>
                        </select>
                      </div>
                      <div>
                        <label className="block text-slate-400 mb-1">Audience</label>
                        <select
                          value={notifForm.recipientRole}
                          onChange={(e) => setNotifForm({ ...notifForm, recipientRole: e.target.value })}
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white"
                        >
                          <option value="citizen">Citizens</option>
                          <option value="supplier">Suppliers & NGOs</option>
                          <option value="responder">Responders</option>
                          <option value="all">All Network</option>
                        </select>
                      </div>
                      <div className="md:col-span-2">
                        <label className="block text-slate-400 mb-1">Alert Title</label>
                        <input
                          type="text"
                          required
                          value={notifForm.title}
                          onChange={(e) => setNotifForm({ ...notifForm, title: e.target.value })}
                          placeholder="e.g., అత్యవసర వరద హెచ్చరిక"
                          className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white"
                        />
                      </div>
                      <div className="md:col-span-3">
                        <input
                          type="text"
                          required
                          value={notifForm.message}
                          onChange={(e) => setNotifForm({ ...notifForm, message: e.target.value })}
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
                )}

                {/* 11. ANALYTICS & REPORTS */}
                {section === 'analytics' && (
                  <div className="space-y-4">
                    <h2 className="text-xl font-bold text-white">Disaster Response Analytics & Impact Reports</h2>
                    <AnalyticsPanel data={analytics} />
                  </div>
                )}

                {/* 12. ADMINISTRATION & SETTINGS */}
                {section === 'admin' && (
                  <div className="space-y-6">
                    <h2 className="text-xl font-bold text-white">Administration, External Adapters & Audit Trail</h2>

                    <div className="rounded-2xl border border-slate-800 bg-[#0b152b] p-5 flex flex-wrap items-center justify-between gap-4">
                      <div>
                        <h3 className="text-sm font-bold text-white">External Weather & Routing Integration Mode</h3>
                        <p className="text-xs text-slate-400 mt-1">
                          Currently running in <strong>{useLiveExternal ? 'Hybrid Live Open-Meteo & OSRM Mode' : 'Deterministic Simulated Demonstration Mode'}</strong>.
                          Simulated telemetry is always explicitly labeled and never presented as live data.
                        </p>
                      </div>
                      <button
                        onClick={handleToggleLiveExternal}
                        className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                          useLiveExternal ? 'bg-emerald-600 text-white' : 'bg-slate-800 border border-slate-700 text-cyan-300'
                        }`}
                      >
                        {useLiveExternal ? 'Switch to Simulated Mode' : 'Enable Live Open-Meteo & OSRM'}
                      </button>
                    </div>

                    <div className="rounded-2xl border border-slate-800 bg-[#0b152b] p-5 space-y-3">
                      <h3 className="text-sm font-bold text-white flex items-center gap-2">
                        <FileText className="w-4 h-4 text-cyan-400" />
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
