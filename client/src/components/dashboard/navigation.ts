import React from 'react';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  Bot,
  Boxes,
  Building2,
  CloudRain,
  Cpu,
  LayoutDashboard,
  Route,
  Settings,
  Truck,
} from 'lucide-react';

export type PortalMode = 'command' | 'citizen' | 'supplier';

export type DashboardSection =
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

export const NAV_ITEMS: Array<{
  id: DashboardSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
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

export const AGENTS_META = [
  { num: 1, name: 'Disaster Intelligence Agent', role: 'Weather, Flood Alerts & Risk Prediction' },
  { num: 2, name: 'Emergency Request Agent', role: 'SOS Triage, NLP & Duplicate Detection' },
  { num: 3, name: 'Smart Inventory Agent', role: 'Stock Tracking & Shortage Detection' },
  { num: 4, name: 'Intelligent Route Agent', role: 'Safe Corridor & Detour Optimization' },
  { num: 5, name: 'Fleet Coordination Agent', role: 'Vehicle Readiness & Breakdown Recovery' },
  { num: 6, name: 'Relief Distribution Agent', role: 'Fair Allocation & Reservation Locking' },
  { num: 7, name: 'Communication Agent', role: 'Multilingual EN/TE/HI & SMS Payloads' },
  { num: 8, name: 'Central Command Agent', role: 'Multi-Agent Synthesis & HITL Approval' },
];

export const ROUTE_DESTINATION_COORDS: Record<string, [number, number]> = {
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
