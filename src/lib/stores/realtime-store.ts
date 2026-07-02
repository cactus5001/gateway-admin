"use client";

import { create } from "zustand";

export interface TransactionRow {
  id: string;
  platform: "bKash" | "Nagad";
  transactionType: string;
  captureMethod: "SMS" | "NOTIFICATION";
  senderNumber: string;
  grossAmount: number;
  cashoutCharge: number;
  netAmount: number;
  transactionId: string;
  status: "PENDING" | "VERIFIED" | "FAILED" | "DISPUTED" | "REFUNDED";
  deviceId: string | null;
  deviceName?: string | null;
  merchantApiKeyId: string | null;
  rawSmsBody?: string | null;
  rawNotificationBody?: string | null;
  webhookDelivered: boolean;
  webhookAttempts: number;
  webhookResponseCode?: number | null;
  logs: any[];
  parsedAt: string;
  createdAt: string;
}

interface TxnState {
  transactions: TransactionRow[];
  newTxnIds: string[]; // ids that should flash
  loading: boolean;
  total: number;

  setTransactions: (rows: TransactionRow[], total?: number) => void;
  upsertTransaction: (row: TransactionRow) => void;
  markNew: (id: string) => void;
  clearNew: (id: string) => void;
  setLoading: (b: boolean) => void;
  updateStatus: (id: string, status: TransactionRow["status"]) => void;
}

export const useTransactionStore = create<TxnState>((set) => ({
  transactions: [],
  newTxnIds: [],
  loading: false,
  total: 0,

  setTransactions: (rows, total) =>
    set({ transactions: rows, total: total ?? rows.length }),

  upsertTransaction: (row) =>
    set((s) => {
      const idx = s.transactions.findIndex((t) => t.id === row.id);
      if (idx >= 0) {
        const copy = [...s.transactions];
        copy[idx] = row;
        return { transactions: copy };
      }
      // new row at top
      return {
        transactions: [row, ...s.transactions].slice(0, 500),
        total: s.total + 1,
      };
    }),

  markNew: (id) =>
    set((s) => (s.newTxnIds.includes(id) ? s : { newTxnIds: [...s.newTxnIds, id] })),

  clearNew: (id) =>
    set((s) => ({ newTxnIds: s.newTxnIds.filter((x) => x !== id) })),

  setLoading: (b) => set({ loading: b }),

  updateStatus: (id, status) =>
    set((s) => ({
      transactions: s.transactions.map((t) =>
        t.id === id ? { ...t, status } : t,
      ),
    })),
}));

export interface DeviceRow {
  id: string;
  deviceName: string;
  deviceModel: string | null;
  androidVersion: string | null;
  isPaired: boolean;
  isActive: boolean;
  lastHeartbeatAt: string | null;
  heartbeatIntervalSeconds: number;
  ipAddress: string | null;
  appVersion: string | null;
  status: "PENDING" | "ACTIVE" | "INACTIVE" | "COMPROMISED";
  registeredAt: string;
  pairedAt: string | null;
  todayTxnCount: number;
}

interface DeviceState {
  devices: DeviceRow[];
  setDevices: (rows: DeviceRow[]) => void;
  upsertDevice: (row: DeviceRow) => void;
  removeDevice: (id: string) => void;
}

export const useDeviceStore = create<DeviceState>((set) => ({
  devices: [],
  setDevices: (rows) => set({ devices: rows }),
  upsertDevice: (row) =>
    set((s) => {
      const idx = s.devices.findIndex((d) => d.id === row.id);
      if (idx >= 0) {
        const copy = [...s.devices];
        copy[idx] = row;
        return { devices: copy };
      }
      return { devices: [row, ...s.devices] };
    }),
  removeDevice: (id) =>
    set((s) => ({ devices: s.devices.filter((d) => d.id !== id) })),
}));
