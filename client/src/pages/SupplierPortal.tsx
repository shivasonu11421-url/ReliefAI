import React, { useState } from 'react';
import { Building2, Check, PackagePlus, Truck, X } from 'lucide-react';
import { apiFetch } from '../services/api';
import { AuthUser, InventoryItem, ReliefOrder, Supplier, Warehouse } from '../types';

interface SupplierPortalProps {
  user: AuthUser | null;
  inventory: InventoryItem[];
  orders: ReliefOrder[];
  suppliers: Supplier[];
  warehouses: Warehouse[];
  onRefresh: () => void;
  onOpenAuth: () => void;
}

export const SupplierPortal: React.FC<SupplierPortalProps> = ({
  user,
  inventory,
  orders,
  warehouses,
  onRefresh,
  onOpenAuth,
}) => {
  const canEdit = user && ['admin', 'supplier', 'ngo'].includes(user.role);

  const [orgForm, setOrgForm] = useState({
    organizationName: '',
    orgType: 'ngo' as 'ngo' | 'supplier' | 'hospital' | 'transport',
    supplierType: 'ngo_hub' as 'commercial_supplier' | 'ngo_hub' | 'medical_depot' | 'government_reserve',
    warehouseName: '',
    region: 'Vijayawada',
    lat: 16.506,
    lng: 80.648,
  });

  const [invForm, setInvForm] = useState({
    warehouseId: warehouses[0]?.id || 'wh_mgl',
    itemName: '',
    category: 'water' as 'water' | 'food' | 'medicine' | 'first_aid' | 'blankets' | 'rescue_gear' | 'power_comms',
    unit: 'units',
    quantityAvailable: 200,
    reorderThreshold: 50,
  });

  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRegisterOrg = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      await apiFetch('/suppliers/register', {
        method: 'POST',
        body: JSON.stringify(orgForm),
      });
      setFeedback(`Registered ${orgForm.organizationName} & warehouse ${orgForm.warehouseName}.`);
      setOrgForm({ ...orgForm, organizationName: '', warehouseName: '' });
      onRefresh();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleAddInventory = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFeedback(null);
    try {
      await apiFetch('/inventory', {
        method: 'POST',
        body: JSON.stringify(invForm),
      });
      setFeedback(`Added ${invForm.quantityAvailable} ${invForm.unit} of ${invForm.itemName}.`);
      setInvForm({ ...invForm, itemName: '' });
      onRefresh();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleUpdateStock = async (id: string, currentQty: number, delta: number) => {
    setError(null);
    try {
      await apiFetch(`/inventory/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ quantityAvailable: Math.max(0, currentQty + delta) }),
      });
      onRefresh();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleOrderAction = async (orderId: string, action: 'accept' | 'reject' | 'in_transit' | 'delivered') => {
    setError(null);
    try {
      await apiFetch(`/orders/${orderId}/supplier-action`, {
        method: 'POST',
        body: JSON.stringify({ action }),
      });
      setFeedback(`Order ${orderId} updated to ${action}.`);
      onRefresh();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const deliveredOrders = orders.filter((o) => o.status === 'delivered');

  return (
    <div className="max-w-6xl mx-auto p-4 md:p-6 space-y-6">
      <div className="rounded-2xl border border-slate-800 bg-[#0b152b] p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <Building2 className="w-5 h-5 text-cyan-400" />
            Supplier, Warehouse & NGO Coordination Portal
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Register depots, manage emergency supplies, accept/fulfill relief orders, and track contribution history.
          </p>
        </div>

        {!canEdit && (
          <button
            onClick={onOpenAuth}
            className="px-4 py-2 rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-bold cursor-pointer"
          >
            Sign In as Supplier / NGO to Manage Orders
          </button>
        )}
      </div>

      {feedback && <div className="p-3 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-xs text-emerald-300">{feedback}</div>}
      {error && <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/40 text-xs text-rose-300">{error}</div>}

      {/* Assigned & Proposed Relief Orders */}
      <div className="rounded-2xl border border-slate-800 bg-[#0b152b] p-5 space-y-4">
        <h3 className="text-sm font-bold text-white flex items-center gap-2">
          <Truck className="w-4 h-4 text-cyan-400" />
          Relief Orders & Fulfillment Queue ({orders.length})
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="text-slate-400 border-b border-slate-800">
              <tr>
                <th className="py-2 pr-3">Order / SOS</th>
                <th className="py-2 pr-3">Supplier / Warehouse</th>
                <th className="py-2 pr-3">Destination</th>
                <th className="py-2 pr-3">Supplies</th>
                <th className="py-2 pr-3">Vehicle</th>
                <th className="py-2 pr-3">Status</th>
                <th className="py-2">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70">
              {orders.map((o) => (
                <tr key={o.id} className="hover:bg-slate-900/40">
                  <td className="py-2.5 pr-3 font-mono text-cyan-300">{o.tracking_code}</td>
                  <td className="py-2.5 pr-3">
                    <div className="font-semibold text-slate-200">{o.supplier_name}</div>
                    <div className="text-[11px] text-slate-400">{o.warehouse_name}</div>
                  </td>
                  <td className="py-2.5 pr-3 text-slate-300">{o.destination_region}</td>
                  <td className="py-2.5 pr-3 text-slate-300">
                    {o.items.map((it, idx) => (
                      <div key={idx}>{it.quantity} {it.unit} {it.itemName}</div>
                    ))}
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-slate-300">{o.vehicle_call_sign || 'TBD'}</td>
                  <td className="py-2.5 pr-3">
                    <span className="px-2 py-0.5 rounded bg-blue-500/15 text-blue-300 font-semibold uppercase text-[10px]">
                      {o.status}
                    </span>
                  </td>
                  <td className="py-2.5">
                    {canEdit ? (
                      <div className="flex flex-wrap gap-1.5">
                        {o.status === 'dispatched' || o.status === 'proposed' ? (
                          <>
                            <button
                              onClick={() => handleOrderAction(o.id, 'accept')}
                              className="px-2 py-1 rounded bg-emerald-600 hover:bg-emerald-500 text-white inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Check className="w-3 h-3" /> Accept
                            </button>
                            <button
                              onClick={() => handleOrderAction(o.id, 'reject')}
                              className="px-2 py-1 rounded bg-rose-600/80 hover:bg-rose-500 text-white inline-flex items-center gap-1 cursor-pointer"
                            >
                              <X className="w-3 h-3" /> Reject
                            </button>
                          </>
                        ) : null}
                        {['dispatched', 'supplier_accepted', 'in_transit'].includes(o.status) && (
                          <button
                            onClick={() => handleOrderAction(o.id, 'delivered')}
                            className="px-2 py-1 rounded bg-cyan-600 hover:bg-cyan-500 text-white font-semibold cursor-pointer"
                          >
                            Mark Delivered
                          </button>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-500">Sign in required</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Inventory + Register Organization */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <form onSubmit={handleAddInventory} className="rounded-2xl border border-slate-800 bg-[#0b152b] p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <PackagePlus className="w-4 h-4 text-cyan-400" />
            Add Emergency Supply SKU
          </h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="block text-slate-400 mb-1">Warehouse</label>
              <select
                value={invForm.warehouseId}
                onChange={(e) => setInvForm({ ...invForm, warehouseId: e.target.value })}
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-2 text-white"
              >
                {warehouses.map((w) => (
                  <option key={w.id} value={w.id}>{w.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Category</label>
              <select
                value={invForm.category}
                onChange={(e) => setInvForm({ ...invForm, category: e.target.value as typeof invForm.category })}
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-2.5 py-2 text-white"
              >
                <option value="water">Drinking Water</option>
                <option value="food">Food / Rations</option>
                <option value="medicine">Medicines</option>
                <option value="first_aid">First Aid</option>
                <option value="blankets">Blankets</option>
                <option value="rescue_gear">Rescue Gear</option>
                <option value="power_comms">Power & Comms</option>
              </select>
            </div>
            <div className="col-span-2">
              <label className="block text-slate-400 mb-1">Item Name</label>
              <input
                type="text"
                required
                value={invForm.itemName}
                onChange={(e) => setInvForm({ ...invForm, itemName: e.target.value })}
                placeholder="e.g., Oral Rehydration Salts (ORS Box)"
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Quantity</label>
              <input
                type="number"
                min={1}
                value={invForm.quantityAvailable}
                onChange={(e) => setInvForm({ ...invForm, quantityAvailable: Number(e.target.value) })}
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Unit</label>
              <input
                type="text"
                value={invForm.unit}
                onChange={(e) => setInvForm({ ...invForm, unit: e.target.value })}
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={!canEdit}
            className="w-full py-2.5 rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-40 text-white font-bold text-xs cursor-pointer"
          >
            Add Supply to Warehouse
          </button>
        </form>

        <form onSubmit={handleRegisterOrg} className="rounded-2xl border border-slate-800 bg-[#0b152b] p-5 space-y-3">
          <h3 className="text-sm font-bold text-white flex items-center gap-2">
            <Building2 className="w-4 h-4 text-blue-400" />
            Register New NGO / Supplier & Warehouse
          </h3>
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="col-span-2">
              <label className="block text-slate-400 mb-1">Organization Name</label>
              <input
                type="text"
                required
                value={orgForm.organizationName}
                onChange={(e) => setOrgForm({ ...orgForm, organizationName: e.target.value })}
                placeholder="e.g., Coastal Care Relief Foundation"
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Warehouse Name</label>
              <input
                type="text"
                required
                value={orgForm.warehouseName}
                onChange={(e) => setOrgForm({ ...orgForm, warehouseName: e.target.value })}
                placeholder="e.g., Machilipatnam Hub"
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white"
              />
            </div>
            <div>
              <label className="block text-slate-400 mb-1">Region</label>
              <input
                type="text"
                required
                value={orgForm.region}
                onChange={(e) => setOrgForm({ ...orgForm, region: e.target.value })}
                className="w-full rounded-lg bg-slate-900 border border-slate-700 px-3 py-2 text-white"
              />
            </div>
          </div>
          <button
            type="submit"
            disabled={!canEdit}
            className="w-full py-2.5 rounded-lg bg-blue-600 hover:bg-blue-500 disabled:opacity-40 text-white font-bold text-xs cursor-pointer"
          >
            Register Organization & Depot
          </button>
        </form>
      </div>

      {/* Live Inventory Adjustment & Contribution History */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl border border-slate-800 bg-[#0b152b] p-5 space-y-3">
          <h3 className="text-sm font-bold text-white">Live Warehouse Stock Levels</h3>
          <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
            {inventory.map((item) => {
              const free = item.quantity_available - item.quantity_reserved;
              const isLow = free <= item.reorder_threshold;
              return (
                <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-900/70 border border-slate-800 p-3 text-xs">
                  <div>
                    <div className="font-semibold text-slate-100">{item.item_name}</div>
                    <div className="text-slate-400">{item.warehouse_name} • {item.category}</div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <div className={`font-bold ${isLow ? 'text-amber-400' : 'text-emerald-400'}`}>
                        {free} free {item.unit}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        Total: {item.quantity_available} | Reserved: {item.quantity_reserved}
                      </div>
                    </div>
                    {canEdit && (
                      <div className="flex gap-1">
                        <button
                          onClick={() => handleUpdateStock(item.id, item.quantity_available, 100)}
                          className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-cyan-300 font-bold cursor-pointer"
                        >
                          +100
                        </button>
                        <button
                          onClick={() => handleUpdateStock(item.id, item.quantity_available, -50)}
                          className="px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold cursor-pointer"
                        >
                          -50
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-2xl border border-slate-800 bg-[#0b152b] p-5 space-y-3">
          <h3 className="text-sm font-bold text-white">Contribution History ({deliveredOrders.length})</h3>
          {deliveredOrders.length === 0 ? (
            <div className="text-xs text-slate-400 py-8 text-center">
              No completed deliveries yet. Mark an active order delivered or run Step 10 of the Demo!
            </div>
          ) : (
            <div className="space-y-2 max-h-72 overflow-y-auto">
              {deliveredOrders.map((o) => (
                <div key={o.id} className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3 text-xs space-y-1">
                  <div className="font-bold text-emerald-300">{o.tracking_code} • {o.destination_region}</div>
                  <div className="text-slate-300">From {o.warehouse_name} via {o.vehicle_call_sign || 'Fleet'}</div>
                  <div className="text-slate-400">Est. people served: {o.estimated_people_served}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
