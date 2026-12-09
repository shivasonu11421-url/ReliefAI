import { WebSocketServer, WebSocket } from 'ws';
import type { Server } from 'node:http';

export type WsEventType =
  | 'agent_activity'
  | 'sos_created'
  | 'sos_updated'
  | 'order_updated'
  | 'vehicle_updated'
  | 'inventory_updated'
  | 'notification'
  | 'weather_updated'
  | 'route_updated'
  | 'simulation_update'
  | 'system_reset';

export interface WsBroadcastPayload {
  type: WsEventType;
  timestamp: string;
  data: unknown;
}

class WsHub {
  private wss: WebSocketServer | null = null;
  private clients = new Set<WebSocket>();

  attach(server: Server): void {
    this.wss = new WebSocketServer({ server, path: '/ws' });
    this.wss.on('connection', (ws) => {
      this.clients.add(ws);
      ws.send(
        JSON.stringify({
          type: 'connected',
          timestamp: new Date().toISOString(),
          data: { message: 'Connected to RELIEFAI real-time coordination stream' },
        })
      );
      ws.on('close', () => {
        this.clients.delete(ws);
      });
      ws.on('error', () => {
        this.clients.delete(ws);
      });
    });
  }

  broadcast(type: WsEventType, data: unknown): void {
    const message: WsBroadcastPayload = {
      type,
      timestamp: new Date().toISOString(),
      data,
    };
    const encoded = JSON.stringify(message);
    for (const client of this.clients) {
      if (client.readyState === WebSocket.OPEN) {
        client.send(encoded);
      }
    }
  }
}

export const wsHub = new WsHub();
