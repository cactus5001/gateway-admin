"use client";

import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  useReactTable,
  type ColumnDef,
  type RowSelectionState,
  type SortingState,
} from "@tanstack/react-table";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  Activity,
  Bell,
  Bookmark,
  BookmarkCheck,
  BookmarkPlus,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Copy,
  Download,
  Eye,
  Filter,
  Loader2,
  MessageSquare,
  MoreHorizontal,
  Pencil,
  Play,
  RefreshCw,
  Search,
  Send,
  Trash2,
  ArrowRight,
  Rows3,
  X,
  XCircle,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  PlatformPill,
  TxnStatusBadge,
  EmptyState,
} from "../primitives";
import { TransactionDetailSheet } from "../transaction-detail-sheet";
import { SavePresetDialog } from "../save-preset-dialog";
import {
  useTransactionStore,
  useDeviceStore,
  type TransactionRow,
} from "@/lib/stores/realtime-store";
import { useAppStore } from "@/lib/stores/app-store";
import {
  useTxnPresetStore,
  type TxnFilters,
  type SavedPreset,
} from "@/lib/stores/txn-presets";
import { formatBDT, formatDateTime, formatNumber } from "@/lib/format";

const SAMPLE_SMS = [
  {
    label: "bKash — Cash In",
    body: "You have received Tk 1,500.00 from 01711234567. TxnID 9K8M2N4P. Balance: Tk 12,450.00.",
    sender: "bKash",
  },
  {
    label: "bKash — Payment",
    body: "Payment of Tk 500.00 received from 01998765432. TxnID 7Y6T5R3E. Ref: ORD-2026-001.",
    sender: "bKash",
  },
  {
    label: "Nagad — Bengali",
    body: "আপনার নগদ একাউন্টে 01811234567 থেকে Tk.2,000.00 জমা হয়েছে। Transaction ID: NX4K9P2M7Q",
    sender: "NAGAD",
  },
  {
    label: "Nagad — English",
    body: "Tk 750.00 Cash In from 01555123456 is successful. TrxID NG7P3K8M2L. Available Balance: 5,230.00.",
    sender: "NAGAD",
  },
];

const DEFAULT_FILTERS: TxnFilters = {
  platform: "ALL",
  status: "ALL",
  sender: "",
  q: "",
  minAmount: "",
  maxAmount: "",
  from: "",
  to: "",
  deviceId: "ALL",
};

function buildQueryString(f: TxnFilters): string {
  const p = new URLSearchParams();
  if (f.platform !== "ALL") p.set("platform", f.platform);
  if (f.status !== "ALL") p.set("status", f.status);
  if (f.deviceId !== "ALL") p.set("deviceId", f.deviceId);
  if (f.sender) p.set("sender", f.sender);
  if (f.q) p.set("q", f.q);
  if (f.minAmount) p.set("minAmount", f.minAmount);
  if (f.maxAmount) p.set("maxAmount", f.maxAmount);
  if (f.from) p.set("from", new Date(f.from).toISOString());
  if (f.to) p.set("to", new Date(f.to + "T23:59:59").toISOString());
  p.set("limit", "500");
  return p.toString();
}

/** Count of non-default filters in a TxnFilters object (used for preset badges). */
function countActiveFilters(f: TxnFilters): number {
  let n = 0;
  if (f.platform !== "ALL") n++;
  if (f.status !== "ALL") n++;
  if (f.deviceId !== "ALL") n++;
  if (f.sender) n++;
  if (f.q) n++;
  if (f.minAmount) n++;
  if (f.maxAmount) n++;
  if (f.from) n++;
  if (f.to) n++;
  return n;
}

/** True when every field in `f` matches the corresponding DEFAULT_FILTERS value. */
function isDefaultFilters(f: TxnFilters): boolean {
  return (
    f.platform === DEFAULT_FILTERS.platform &&
    f.status === DEFAULT_FILTERS.status &&
    f.deviceId === DEFAULT_FILTERS.deviceId &&
    !f.sender &&
    !f.q &&
    !f.minAmount &&
    !f.maxAmount &&
    !f.from &&
    !f.to
  );
}

function CopyButton({ value }: { value: string }) {
  return (
    <button
      onClick={(e) => {
        e.stopPropagation();
        navigator.clipboard
          .writeText(value)
          .then(() => toast.success("Transaction ID copied."))
          .catch(() => toast.error("Copy failed."));
      }}
      className="rounded p-1 text-muted-foreground hover:text-foreground"
      aria-label="Copy transaction ID"
    >
      <Copy className="size-3" />
    </button>
  );
}

function CaptureIcon({ method }: { method: "SMS" | "NOTIFICATION" }) {
  return method === "SMS" ? (
    <MessageSquare className="size-3.5 text-muted-foreground" />
  ) : (
    <Bell className="size-3.5 text-info" />
  );
}

export function TransactionsView() {
  const transactions = useTransactionStore((s) => s.transactions);
  const newTxnIds = useTransactionStore((s) => s.newTxnIds);
  const setTransactions = useTransactionStore((s) => s.setTransactions);
  const updateStatus = useTransactionStore((s) => s.updateStatus);
  const upsertTransaction = useTransactionStore((s) => s.upsertTransaction);
  const markNew = useTransactionStore((s) => s.markNew);
  const clearNew = useTransactionStore((s) => s.clearNew);
  const total = useTransactionStore((s) => s.total);

  const devices = useDeviceStore((s) => s.devices);
  const pendingTxnDeviceId = useAppStore((s) => s.pendingTxnDeviceId);
  const setPendingTxnDeviceId = useAppStore((s) => s.setPendingTxnDeviceId);
  const realtimeConnected = useAppStore((s) => s.realtimeConnected);
  const setView = useAppStore((s) => s.setView);

  // Saved filter presets (localStorage-persisted via the store).
  const presets = useTxnPresetStore((s) => s.presets);
  const activePresetId = useTxnPresetStore((s) => s.activePresetId);
  const setActivePreset = useTxnPresetStore((s) => s.setActive);
  const hydratePresets = useTxnPresetStore((s) => s.hydrate);
  const addPresetAction = useTxnPresetStore((s) => s.addPreset);
  const deletePresetAction = useTxnPresetStore((s) => s.deletePreset);
  const activePreset: SavedPreset | null =
    presets.find((p) => p.id === activePresetId) ?? null;

  const [filters, setFilters] = useState<TxnFilters>(DEFAULT_FILTERS);
  const [appliedFilters, setAppliedFilters] = useState<TxnFilters>(DEFAULT_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [sorting, setSorting] = useState<SortingState>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});
  const [bulkBusy, setBulkBusy] = useState(false);
  const [density, setDensity] = useState<"compact" | "comfortable" | "spacious">(
    "comfortable",
  );

  const densityRowPad =
    density === "compact"
      ? "py-1.5"
      : density === "spacious"
        ? "py-4"
        : "py-2.5";

  // Presets dropdown (controlled so the header chip can also open it).
  const [presetMenuOpen, setPresetMenuOpen] = useState(false);
  const [saveDialogState, setSaveDialogState] = useState<{
    open: boolean;
    mode: "create" | "rename";
    presetId?: string;
    initialName: string;
  }>({ open: false, mode: "create", initialName: "" });

  // Track whether the "preset unsaved" toast has already fired this session.
  const unsavedToastShownRef = useRef(false);

  // Hydrate the preset store from localStorage on mount.
  useEffect(() => {
    hydratePresets();
  }, [hydratePresets]);

  // Transaction detail sheet
  const [detailTxnId, setDetailTxnId] = useState<string | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);

  // Listen for deep-link open requests (from URL hash #txn/<id>)
  useEffect(() => {
    function handler(e: Event) {
      const id = (e as CustomEvent<string>).detail;
      if (id) {
        setDetailTxnId(id);
        setDetailOpen(true);
      }
    }
    window.addEventListener("gw:open-txn-detail", handler);
    return () => window.removeEventListener("gw:open-txn-detail", handler);
  }, []);

  // Simulate SMS dialog
  const [simOpen, setSimOpen] = useState(false);
  const [simBody, setSimBody] = useState(SAMPLE_SMS[0].body);
  const [simSender, setSimSender] = useState(SAMPLE_SMS[0].sender);
  const [simCapture, setSimCapture] = useState<"SMS" | "NOTIFICATION">("SMS");
  const [simDeviceId, setSimDeviceId] = useState<string>("auto");
  const [simSubmitting, setSimSubmitting] = useState(false);

  const fetchTxns = useCallback(
    async (silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const res = await fetch(
          `/api/transactions?${buildQueryString(appliedFilters)}`,
          { cache: "no-store" },
        );
        if (!res.ok) {
          toast.error("Failed to load transactions.");
          return;
        }
        const json = await res.json();
        setTransactions(json.rows || [], json.total);
      } catch {
        toast.error("Network error loading transactions.");
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [appliedFilters, setTransactions],
  );

  // Pending device filter handed off from Devices view
  useEffect(() => {
    if (pendingTxnDeviceId) {
      const next = { ...DEFAULT_FILTERS, deviceId: pendingTxnDeviceId };
      setFilters(next);
      setAppliedFilters(next);
      setPendingTxnDeviceId(null);
      setLoading(true);
    }
  }, [pendingTxnDeviceId, setPendingTxnDeviceId]);

  useEffect(() => {
    fetchTxns(true);
  }, [appliedFilters]);

  const columns = useMemo<ColumnDef<TransactionRow>[]>(
    () => [
      {
        id: "select",
        header: ({ table }) => (
          <div className="flex items-center justify-center">
            <Checkbox
              checked={
                table.getIsAllPageRowsSelected() ||
                (table.getIsSomePageRowsSelected() && "indeterminate")
              }
              onCheckedChange={(value) => {
                if (value === "indeterminate") {
                  table.toggleAllPageRowsSelected(false);
                } else {
                  table.toggleAllPageRowsSelected(!!value);
                }
              }}
              aria-label="Select all rows"
              className="size-3.5"
            />
          </div>
        ),
        cell: ({ row }) => (
          <div className="flex items-center justify-center">
            <Checkbox
              checked={row.getIsSelected()}
              onCheckedChange={(value) => row.toggleSelected(!!value)}
              onClick={(e) => e.stopPropagation()}
              aria-label="Select row"
              className="size-3.5"
            />
          </div>
        ),
        size: 36,
        enableSorting: false,
      },
      {
        id: "expand",
        header: "",
        cell: ({ row }) => (
          <button
            onClick={(e) => {
              e.stopPropagation();
              setExpandedId((id) => (id === row.original.id ? null : row.original.id));
            }}
            className="rounded p-1 text-muted-foreground hover:text-foreground"
            aria-label={expandedId === row.original.id ? "Collapse row" : "Expand row"}
          >
            {expandedId === row.original.id ? (
              <ChevronDown className="size-3.5" />
            ) : (
              <ChevronRight className="size-3.5" />
            )}
          </button>
        ),
        size: 32,
      },
      {
        accessorKey: "createdAt",
        header: "Timestamp",
        cell: ({ row }) => (
          <span className="text-xs text-mono text-muted-foreground">
            {formatDateTime(row.original.createdAt)}
          </span>
        ),
      },
      {
        accessorKey: "platform",
        header: "Platform",
        cell: ({ row }) => <PlatformPill platform={row.original.platform} />,
      },
      {
        accessorKey: "transactionType",
        header: "Type",
        cell: ({ row }) => (
          <Badge variant="outline" className="rounded font-medium">
            {row.original.transactionType.replace("_", " ")}
          </Badge>
        ),
      },
      {
        id: "capture",
        header: "Capture",
        cell: ({ row }) => <CaptureIcon method={row.original.captureMethod} />,
      },
      {
        accessorKey: "senderNumber",
        header: "Sender",
        cell: ({ row }) => (
          <span className="text-xs text-mono text-foreground">
            {row.original.senderNumber}
          </span>
        ),
      },
      {
        accessorKey: "grossAmount",
        header: () => <div className="text-right">Gross</div>,
        cell: ({ row }) => (
          <div className="text-right text-xs text-mono text-foreground">
            {formatBDT(row.original.grossAmount)}
          </div>
        ),
      },
      {
        accessorKey: "cashoutCharge",
        header: () => <div className="text-right">Fee</div>,
        cell: ({ row }) => (
          <div className="text-right text-xs text-mono text-muted-foreground">
            {formatBDT(row.original.cashoutCharge)}
          </div>
        ),
      },
      {
        accessorKey: "netAmount",
        header: () => <div className="text-right">Net</div>,
        cell: ({ row }) => (
          <div
            key={row.original.netAmount}
            className="number-roll text-right text-sm text-mono font-semibold text-foreground"
          >
            {formatBDT(row.original.netAmount)}
          </div>
        ),
      },
      {
        accessorKey: "transactionId",
        header: "Transaction ID",
        cell: ({ row }) => (
          <div className="flex items-center gap-1">
            <span className="max-w-[140px] truncate text-xs text-mono text-muted-foreground">
              {row.original.transactionId}
            </span>
            <CopyButton value={row.original.transactionId} />
          </div>
        ),
      },
      {
        accessorKey: "status",
        header: "Status",
        cell: ({ row }) => <TxnStatusBadge status={row.original.status} />,
      },
      {
        accessorKey: "deviceName",
        header: "Device",
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {row.original.deviceName || "—"}
          </span>
        ),
      },
      {
        id: "actions",
        header: "",
        cell: ({ row }) => (
          <RowActions
            txn={row.original}
            onStatus={updateStatus}
            onView={() => {
              setDetailTxnId(row.original.id);
              setDetailOpen(true);
            }}
          />
        ),
      },
    ],
    [expandedId, updateStatus],
  );

  const table = useReactTable({
    data: transactions,
    columns,
    state: { sorting, rowSelection },
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getRowId: (row) => row.id,
    enableRowSelection: true,
  });

  const selectedCount = table.getSelectedRowModel().rows.length;
  const selectedRows = table.getSelectedRowModel().rows.map((r) => r.original);
  const selectedVolume = selectedRows.reduce((s, t) => s + t.netAmount, 0);

  function applyFilters() {
    setAppliedFilters(filters);
    setShowFilters(false);
    setLoading(true);
  }

  function resetFilters() {
    setFilters(DEFAULT_FILTERS);
    setAppliedFilters(DEFAULT_FILTERS);
    setActivePreset(null);
    setLoading(true);
  }

  /**
   * Wrapper around setFilters for the filter-panel inputs. When a preset is
   * active and the user manually edits a filter, the active preset is cleared
   * (since the current filters no longer match it). A subtle toast is shown
   * the first time this happens per session.
   */
  const setFilter = useCallback(
    (key: keyof TxnFilters, value: string) => {
      if (activePresetId) {
        setActivePreset(null);
        if (!unsavedToastShownRef.current) {
          unsavedToastShownRef.current = true;
          toast.info("Preset unsaved — filters modified", {
            description: "Save as a new preset or update the active one.",
          });
        }
      }
      setFilters((f) => ({ ...f, [key]: value }));
    },
    [activePresetId, setActivePreset],
  );

  function applyPreset(preset: SavedPreset) {
    setFilters(preset.filters);
    setAppliedFilters(preset.filters);
    setActivePreset(preset.id);
    setLoading(true);
    setPresetMenuOpen(false);
    toast.success(`Applied preset "${preset.name}"`);
  }

  function openSavePresetDialog(mode: "create" | "rename") {
    setSaveDialogState({
      open: true,
      mode,
      presetId: mode === "rename" ? activePresetId ?? undefined : undefined,
      initialName: mode === "rename" ? activePreset?.name ?? "" : "",
    });
    setPresetMenuOpen(false);
  }

  function handleSavedPreset(id: string) {
    setActivePreset(id);
    // Sync appliedFilters with the just-saved filters so the table reflects
    // the preset (the user is committing this filter set as their view).
    setAppliedFilters(filters);
    setLoading(true);
  }

  function handleDeleteActivePreset() {
    if (!activePreset) return;
    const snapshot = activePreset;
    deletePresetAction(snapshot.id);
    setPresetMenuOpen(false);
    toast(`Deleted preset "${snapshot.name}"`, {
      action: {
        label: "Undo",
        onClick: () => {
          const restored = addPresetAction(snapshot.name, snapshot.filters);
          setActivePreset(restored.id);
          toast.success(`Restored "${restored.name}".`);
        },
      },
    });
  }

  function clearAllFromMenu() {
    resetFilters();
    setPresetMenuOpen(false);
  }

  async function exportCsv() {
    try {
      const res = await fetch(
        `/api/transactions/export?${buildQueryString(appliedFilters)}`,
      );
      if (!res.ok) {
        toast.error("Export failed.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `transactions-${Date.now()}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("CSV exported.");
    } catch {
      toast.error("Export failed.");
    }
  }

  async function bulkExportSelected() {
    const selectedIds = Object.keys(rowSelection);
    if (selectedIds.length === 0) return;
    const selectedRows = transactions.filter((t) => selectedIds.includes(t.id));
    if (selectedRows.length === 0) return;
    // Build CSV in the browser (small subset)
    const headers = [
      "transactionId",
      "platform",
      "transactionType",
      "captureMethod",
      "senderNumber",
      "grossAmount",
      "cashoutCharge",
      "netAmount",
      "status",
      "deviceName",
      "createdAt",
    ];
    const escape = (v: unknown) => {
      const s = v == null ? "" : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [headers.join(",")];
    for (const t of selectedRows) {
      lines.push(
        [
          t.transactionId,
          t.platform,
          t.transactionType,
          t.captureMethod,
          t.senderNumber,
          t.grossAmount,
          t.cashoutCharge,
          t.netAmount,
          t.status,
          t.deviceName || "",
          t.createdAt,
        ]
          .map(escape)
          .join(","),
      );
    }
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `transactions-selected-${selectedRows.length}-${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${selectedRows.length} transaction${selectedRows.length === 1 ? "" : "s"}.`);
  }

  async function bulkUpdateStatus(status: TransactionRow["status"]) {
    const ids = Object.keys(rowSelection);
    if (ids.length === 0) return;
    setBulkBusy(true);
    try {
      const res = await fetch("/api/transactions/bulk-status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids, status }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Bulk update failed.");
        return;
      }
      // Optimistic local update
      ids.forEach((id) => updateStatus(id, status));
      toast.success(
        `Updated ${json.updated} transaction${json.updated === 1 ? "" : "s"} to ${status}.`,
      );
      setRowSelection({});
    } catch {
      toast.error("Network error.");
    } finally {
      setBulkBusy(false);
    }
  }

  async function simulateSms() {
    setSimSubmitting(true);
    try {
      const res = await fetch("/api/simulate/sms", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          body: simBody,
          senderAddress: simSender,
          captureMethod: simCapture,
          deviceId: simDeviceId === "auto" ? undefined : simDeviceId,
        }),
      });
      const json = await res.json();
      if (json.status === "success") {
        toast.success("Transaction captured.", {
          description: `${json.transaction.platform} · ${formatBDT(json.transaction.grossAmount)}`,
        });
        // Mark as locally-initiated so the realtime-toast hook doesn't
        // fire a duplicate background toast for our own action.
        window.dispatchEvent(new CustomEvent("gw:initiated-txn", { detail: json.transaction.id }));
        // Defensively upsert directly into the store so the UI updates
        // immediately even if the realtime socket hasn't delivered yet.
        upsertTransaction(json.transaction);
        markNew(json.transaction.id);
        setTimeout(() => clearNew(json.transaction.id), 1500);
        setSimOpen(false);
      } else {
        toast.error(json.message || json.reason || "Simulate failed.");
      }
    } catch {
      toast.error("Network error.");
    } finally {
      setSimSubmitting(false);
    }
  }

  const hasActiveFilters =
    appliedFilters.platform !== "ALL" ||
    appliedFilters.status !== "ALL" ||
    appliedFilters.deviceId !== "ALL" ||
    appliedFilters.sender ||
    appliedFilters.q ||
    appliedFilters.minAmount ||
    appliedFilters.maxAmount ||
    appliedFilters.from ||
    appliedFilters.to;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="flex items-center gap-2 text-lg font-semibold text-foreground section-heading-accent">
            Transaction ledger
            {realtimeConnected && (
              <span className="badge-shimmer inline-flex items-center gap-1.5 rounded-full border border-success/30 bg-success/10 px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-success">
                <span className="relative size-1.5">
                  <span className="absolute inline-flex size-full rounded-full bg-success/70 animate-ping-soft" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-success" />
                </span>
                Live
              </span>
            )}
          </h2>
          <p className="text-sm text-muted-foreground">
            {formatNumber(total)} total
            {transactions.length > 0 && (
              <span className="ml-2 text-xs">
                · showing {formatNumber(transactions.length)}
                {transactions.length >= 500 && " (capped at 500)"}
              </span>
            )}
          </p>
          {activePreset && (
            <button
              type="button"
              onClick={() => setPresetMenuOpen(true)}
              className="mt-2 inline-flex items-center gap-1.5 rounded-full border border-info/30 bg-info/10 px-2.5 py-1 text-[11px] font-medium text-info transition-colors hover:bg-info/20 focus:outline-none focus-visible:ring-2 focus-visible:ring-info/40"
              aria-label={`Active preset: ${activePreset.name}. Open presets menu.`}
            >
              <BookmarkCheck className="size-3" />
              <span className="max-w-[200px] truncate">{activePreset.name}</span>
              <span className="rounded bg-info/20 px-1 py-0.5 text-[9px] uppercase tracking-wider text-info">
                active
              </span>
            </button>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <Rows3 className="size-3.5" />
                <span className="capitalize">{density}</span>
                <ChevronDown className="size-3 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-40">
              <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Row density
              </DropdownMenuLabel>
              {(["compact", "comfortable", "spacious"] as const).map((d) => (
                <DropdownMenuItem
                  key={d}
                  onClick={() => setDensity(d)}
                  className={`gap-2 capitalize ${density === d ? "bg-info/10 text-info" : ""}`}
                >
                  {density === d && <Check className="size-3" />}
                  {density !== d && <span className="size-3" />}
                  {d}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSimOpen(true)}
            className="text-info"
          >
            <Play className="size-3.5" />
            Simulate SMS
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowFilters((v) => !v)}
          >
            <Filter className="size-3.5" />
            Filters
            {hasActiveFilters && (
              <span className="ml-1 size-1.5 rounded-full bg-info" />
            )}
          </Button>
          <DropdownMenu open={presetMenuOpen} onOpenChange={setPresetMenuOpen}>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <Bookmark className="size-3.5" />
                Presets
                <ChevronDown className="size-3.5 text-muted-foreground" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="w-72 border-border bg-popover p-1 shadow-inner-glow"
            >
              {presets.length > 0 && (
                <>
                  <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Saved presets
                  </DropdownMenuLabel>
                  <div className="max-h-64 overflow-y-auto scrollbar-thin">
                    {presets.map((preset) => {
                      const isActive = preset.id === activePresetId;
                      return (
                        <DropdownMenuItem
                          key={preset.id}
                          onClick={() => applyPreset(preset)}
                          className={
                            isActive
                              ? "gap-2 bg-info/10 text-info focus:bg-info/15 focus:text-info"
                              : "gap-2"
                          }
                        >
                          {isActive ? (
                            <Check className="size-3.5 text-info" />
                          ) : (
                            <Bookmark className="size-3.5 text-muted-foreground" />
                          )}
                          <span className="flex-1 truncate text-sm">
                            {preset.name}
                          </span>
                          <span className="rounded bg-secondary/80 px-1.5 py-0.5 text-[10px] text-mono text-muted-foreground">
                            {countActiveFilters(preset.filters)}
                          </span>
                          {isActive && (
                            <span className="rounded bg-info/20 px-1 py-0.5 text-[9px] uppercase tracking-wider text-info">
                              active
                            </span>
                          )}
                        </DropdownMenuItem>
                      );
                    })}
                  </div>
                  <DropdownMenuSeparator />
                </>
              )}

              {isDefaultFilters(filters) ? (
                <Tooltip>
                  <TooltipTrigger asChild>
                    <div
                      role="menuitem"
                      aria-disabled="true"
                      className="flex cursor-not-allowed items-center gap-2 rounded-sm px-2 py-1.5 text-sm opacity-50"
                    >
                      <BookmarkPlus className="size-3.5" />
                      Save current as preset…
                    </div>
                  </TooltipTrigger>
                  <TooltipContent side="left">
                    Set at least one filter to save a preset
                  </TooltipContent>
                </Tooltip>
              ) : (
                <DropdownMenuItem onClick={() => openSavePresetDialog("create")}>
                  <BookmarkPlus className="size-3.5" />
                  Save current as preset…
                </DropdownMenuItem>
              )}

              <DropdownMenuItem
                disabled={!activePresetId}
                onClick={() => openSavePresetDialog("rename")}
              >
                <Pencil className="size-3.5" />
                Rename active preset…
              </DropdownMenuItem>
              <DropdownMenuItem
                variant="destructive"
                disabled={!activePresetId}
                onClick={handleDeleteActivePreset}
              >
                <Trash2 className="size-3.5" />
                Delete active preset
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={clearAllFromMenu}>
                <X className="size-3.5" />
                Clear filters
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button variant="outline" size="sm" onClick={exportCsv}>
            <Download className="size-3.5" />
            Export
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              setView("reports");
              setTimeout(() => {
                window.dispatchEvent(
                  new CustomEvent("gw:open-report-dialog", {
                    detail: {
                      type: "transaction_export",
                      format: "csv",
                      filters: {
                        platform: appliedFilters.platform,
                        status: appliedFilters.status,
                        dateRange:
                          appliedFilters.from || appliedFilters.to
                            ? undefined
                            : "30d",
                        from: appliedFilters.from
                          ? new Date(appliedFilters.from).toISOString()
                          : undefined,
                        to: appliedFilters.to
                          ? new Date(appliedFilters.to + "T23:59:59").toISOString()
                          : undefined,
                      },
                    },
                  }),
                );
              }, 300);
            }}
            className="text-info"
            title="Schedule a recurring export or one-off download"
          >
            <CalendarClock className="size-3.5" />
            Schedule export
          </Button>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => fetchTxns()}
            disabled={refreshing}
          >
            {refreshing ? (
              <Loader2 className="size-3.5 animate-spin" />
            ) : (
              <RefreshCw className="size-3.5" />
            )}
            Refresh
          </Button>
        </div>
      </div>

      {/* Filters panel */}
      <AnimatePresence>
        {showFilters && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="rounded-lg border border-border bg-card p-4 shadow-inner-glow">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="space-y-1.5">
                  <Label className="text-xs">Platform</Label>
                  <Select
                    value={filters.platform}
                    onValueChange={(v) => setFilter("platform", v)}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="All" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All platforms</SelectItem>
                      <SelectItem value="bKash">bKash</SelectItem>
                      <SelectItem value="Nagad">Nagad</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Status</Label>
                  <Select
                    value={filters.status}
                    onValueChange={(v) => setFilter("status", v)}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="All" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All statuses</SelectItem>
                      <SelectItem value="PENDING">Pending</SelectItem>
                      <SelectItem value="VERIFIED">Verified</SelectItem>
                      <SelectItem value="FAILED">Failed</SelectItem>
                      <SelectItem value="DISPUTED">Disputed</SelectItem>
                      <SelectItem value="REFUNDED">Refunded</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Device</Label>
                  <Select
                    value={filters.deviceId}
                    onValueChange={(v) => setFilter("deviceId", v)}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="All" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ALL">All devices</SelectItem>
                      {devices.map((d) => (
                        <SelectItem key={d.id} value={d.id}>
                          {d.deviceName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Transaction ID search</Label>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
                    <Input
                      placeholder="TxnID..."
                      className="h-9 pl-8 text-mono text-xs"
                      value={filters.q}
                      onChange={(e) => setFilter("q", e.target.value)}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Sender number</Label>
                  <Input
                    placeholder="01XXXXXXXXX"
                    className="h-9 text-mono text-xs"
                    value={filters.sender}
                    onChange={(e) => setFilter("sender", e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Min amount (৳)</Label>
                  <Input
                    type="number"
                    placeholder="0"
                    className="h-9 text-mono text-xs"
                    value={filters.minAmount}
                    onChange={(e) => setFilter("minAmount", e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Max amount (৳)</Label>
                  <Input
                    type="number"
                    placeholder="∞"
                    className="h-9 text-mono text-xs"
                    value={filters.maxAmount}
                    onChange={(e) => setFilter("maxAmount", e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">From date</Label>
                  <Input
                    type="date"
                    className="h-9 text-mono text-xs"
                    value={filters.from}
                    onChange={(e) => setFilter("from", e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">To date</Label>
                  <Input
                    type="date"
                    className="h-9 text-mono text-xs"
                    value={filters.to}
                    onChange={(e) => setFilter("to", e.target.value)}
                  />
                </div>
              </div>
              <div className="mt-4 flex items-center justify-end gap-2">
                <Button variant="ghost" size="sm" onClick={resetFilters}>
                  <X className="size-3.5" />
                  Reset
                </Button>
                <Button size="sm" onClick={applyFilters}>
                  Apply filters
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Bulk action bar */}
      <AnimatePresence>
        {selectedCount > 0 && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.18 }}
            className="frosted-panel sticky top-0 z-20 flex flex-wrap items-center gap-2 rounded-lg border border-info/30 bg-info/5 px-4 py-2.5 shadow-inner-glow"
          >
            <div className="flex items-center gap-2">
              <span className="flex size-6 items-center justify-center rounded-full bg-info/20 text-mono text-[11px] font-semibold text-info">
                {selectedCount}
              </span>
              <span className="text-xs font-semibold text-foreground">
                {selectedCount === 1 ? "transaction" : "transactions"} selected
              </span>
              <span className="hidden text-[10px] text-muted-foreground sm:inline">
                · ৳ {selectedVolume.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} net
              </span>
            </div>

            <div className="ml-auto flex flex-wrap items-center gap-1.5">
              <Button
                variant="outline"
                size="sm"
                onClick={bulkExportSelected}
                disabled={bulkBusy}
                className="h-7 border-border bg-card/60 text-[11px]"
              >
                <Download className="size-3" />
                Export selected
              </Button>
              <div className="mx-1 h-5 w-px bg-border" />
              <span className="hidden text-[10px] uppercase tracking-wider text-muted-foreground sm:inline">
                Set status:
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => bulkUpdateStatus("VERIFIED")}
                disabled={bulkBusy}
                className="h-7 border-success/30 bg-card/60 text-[11px] text-success hover:bg-success/10"
              >
                {bulkBusy ? <Loader2 className="size-3 animate-spin" /> : <CheckCircle2 className="size-3" />}
                Verify
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => bulkUpdateStatus("DISPUTED")}
                disabled={bulkBusy}
                className="h-7 border-info/30 bg-card/60 text-[11px] text-info hover:bg-info/10"
              >
                <ArrowRight className="size-3" />
                Dispute
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => bulkUpdateStatus("FAILED")}
                disabled={bulkBusy}
                className="h-7 border-error/30 bg-card/60 text-[11px] text-error hover:bg-error/10"
              >
                <XCircle className="size-3" />
                Fail
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => bulkUpdateStatus("REFUNDED")}
                disabled={bulkBusy}
                className="h-7 border-border bg-card/60 text-[11px] text-muted-foreground hover:bg-secondary"
              >
                <Send className="size-3" />
                Refund
              </Button>
              <div className="mx-1 h-5 w-px bg-border" />
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setRowSelection({})}
                disabled={bulkBusy}
                className="h-7 text-[11px] text-muted-foreground"
                aria-label="Clear selection"
              >
                <X className="size-3" />
                Clear
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Table */}
      <div className="gradient-border-card relative overflow-hidden rounded-lg border border-border bg-card shadow-inner-glow">
        <div className="max-h-[calc(100vh-280px)] overflow-auto scrollbar-thin">
          <Table>
            <TableHeader className="sticky top-0 z-10 bg-secondary/60 backdrop-blur-sm">
              {table.getHeaderGroups().map((hg) => (
                <TableRow key={hg.id} className="border-border hover:bg-transparent">
                  {hg.headers.map((header, hi) => (
                    <TableHead
                      key={header.id}
                      className={`group relative h-9 px-3 text-[10px] uppercase tracking-wider text-muted-foreground ${
                        hi === 0 || hi === 1
                          ? "sticky z-20 bg-secondary/95 backdrop-blur-sm"
                          : ""
                      } ${hi === 0 ? "left-0" : ""} ${hi === 1 ? "left-9" : ""}`}
                      style={{
                        width: header.getSize() !== 150 ? header.getSize() : undefined,
                      }}
                    >
                      {flexRender(
                        header.column.columnDef.header,
                        header.getContext(),
                      )}
                      {/* Visual resize handle */}
                      <span
                        aria-hidden
                        className="absolute right-0 top-1/2 h-3 w-px -translate-y-1/2 bg-border opacity-0 transition-opacity group-hover:opacity-100"
                      />
                    </TableHead>
                  ))}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {loading && transactions.length === 0 ? (
                Array.from({ length: 6 }).map((_, rowIdx) => (
                  <TableRow key={`sk-${rowIdx}`} className="border-border">
                    {Array.from({ length: columns.length }).map((_, j) => (
                      <TableCell
                        key={j}
                        className={`px-3 ${densityRowPad}`}
                      >
                        <div
                          className="skeleton-row h-3.5 rounded"
                          style={{
                            width: `${50 + ((j + rowIdx) % 4) * 12}%`,
                            animationDelay: `-${Math.min(rowIdx * 0.18, 1.2)}s`,
                          }}
                        />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              ) : table.getRowModel().rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={columns.length} className="py-12">
                    <EmptyState
                      icon={Activity}
                      title="No transactions found"
                      description="Try adjusting filters or simulate an SMS capture to seed the ledger."
                      action={
                        <Button size="sm" onClick={() => setSimOpen(true)}>
                          <Play className="size-3.5" />
                          Create your first transaction
                        </Button>
                      }
                    />
                  </TableCell>
                </TableRow>
              ) : (
                table.getRowModel().rows.map((row) => {
                  const isNew = newTxnIds.includes(row.original.id);
                  const isExpanded = expandedId === row.original.id;
                  const isSelected = row.getIsSelected();
                  return (
                    <Fragment key={row.id}>
                      <TableRow
                        data-state={isExpanded ? "selected" : undefined}
                        onClick={() =>
                          setExpandedId((id) =>
                            id === row.original.id ? null : row.original.id,
                          )
                        }
                        className={`row-hover-accent row-hover-gradient cursor-pointer border-t border-border transition-colors hover:bg-secondary/30 ${
                          isSelected ? "bg-info/5" : ""
                        } ${isNew ? "animate-row-flash" : ""}`}
                      >
                        {row.getVisibleCells().map((cell, ci) => (
                          <TableCell
                            key={cell.id}
                            className={`px-3 ${densityRowPad} ${
                              ci === 0 || ci === 1
                                ? "sticky z-[5] bg-card"
                                : ""
                            } ${ci === 0 ? "left-0" : ""} ${ci === 1 ? "left-9" : ""} ${
                              isSelected && (ci === 0 || ci === 1) ? "bg-info/5" : ""
                            }`}
                          >
                            {flexRender(
                              cell.column.columnDef.cell,
                              cell.getContext(),
                            )}
                          </TableCell>
                        ))}
                      </TableRow>
                      {isExpanded && (
                        <TableRow
                          key={`${row.id}-detail`}
                          className="hover:bg-transparent"
                        >
                          <TableCell
                            colSpan={columns.length}
                            className="bg-secondary/20 p-4"
                          >
                            <RowDetail txn={row.original} />
                          </TableCell>
                        </TableRow>
                      )}
                    </Fragment>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>

      {/* Simulate SMS dialog */}
      <Dialog open={simOpen} onOpenChange={setSimOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <span className="size-2 rounded-full bg-info" />
              Sandbox simulator
            </DialogTitle>
            <DialogDescription>
              Paste an SMS body and capture method. A transaction will be parsed,
              inserted, and broadcast in realtime.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label className="text-xs">Sample message</Label>
              <Select
                value={simBody}
                onValueChange={(v) => {
                  const s = SAMPLE_SMS.find((x) => x.body === v);
                  if (s) {
                    setSimBody(s.body);
                    setSimSender(s.sender);
                  }
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder="Pick a sample" />
                </SelectTrigger>
                <SelectContent>
                  {SAMPLE_SMS.map((s) => (
                    <SelectItem key={s.label} value={s.body}>
                      {s.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label className="text-xs">Raw body</Label>
              <Textarea
                value={simBody}
                onChange={(e) => setSimBody(e.target.value)}
                className="min-h-24 text-mono text-xs"
                placeholder="You have received Tk 1,500.00 from 01711234567. TxnID 9K8M2N4P."
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label className="text-xs">Sender address</Label>
                <Input
                  value={simSender}
                  onChange={(e) => setSimSender(e.target.value)}
                  className="text-mono text-xs"
                />
              </div>
              <div className="space-y-2">
                <Label className="text-xs">Capture method</Label>
                <Select
                  value={simCapture}
                  onValueChange={(v) => setSimCapture(v as "SMS" | "NOTIFICATION")}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="SMS">SMS</SelectItem>
                    <SelectItem value="NOTIFICATION">Notification</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label className="text-xs">Device</Label>
              <Select value={simDeviceId} onValueChange={setSimDeviceId}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">Auto (first paired)</SelectItem>
                  {devices.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.deviceName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setSimOpen(false)}
              disabled={simSubmitting}
            >
              Cancel
            </Button>
            <Button onClick={simulateSms} disabled={simSubmitting || !simBody}>
              {simSubmitting ? (
                <Loader2 className="size-3.5 animate-spin" />
              ) : (
                <Play className="size-3.5" />
              )}
              Capture
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <TransactionDetailSheet
        txnId={detailTxnId}
        open={detailOpen}
        onOpenChange={setDetailOpen}
      />

      <SavePresetDialog
        open={saveDialogState.open}
        onOpenChange={(o) =>
          setSaveDialogState((s) => ({ ...s, open: o }))
        }
        mode={saveDialogState.mode}
        presetId={saveDialogState.presetId}
        initialName={saveDialogState.initialName}
        currentFilters={filters}
        onSaved={handleSavedPreset}
      />
    </div>
  );
}

function RowActions({
  txn,
  onStatus,
  onView,
}: {
  txn: TransactionRow;
  onStatus: (id: string, status: TransactionRow["status"]) => void;
  onView: () => void;
}) {
  const [busy, setBusy] = useState(false);

  async function changeStatus(status: TransactionRow["status"]) {
    setBusy(true);
    try {
      const res = await fetch(`/api/transactions/${txn.id}/status`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const json = await res.json();
      if (!res.ok) {
        toast.error(json.error || "Status update failed.");
        return;
      }
      onStatus(txn.id, status);
      toast.success(`Marked ${status.toLowerCase()}.`);
    } catch {
      toast.error("Network error.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          onClick={(e) => e.stopPropagation()}
          disabled={busy}
          aria-label="Row actions"
          className="rounded p-1 text-muted-foreground hover:text-foreground disabled:opacity-50"
        >
          {busy ? (
            <Loader2 className="size-3.5 animate-spin" />
          ) : (
            <MoreHorizontal className="size-3.5" />
          )}
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuLabel className="text-[10px] uppercase tracking-wider text-muted-foreground">
          Status
        </DropdownMenuLabel>
        <DropdownMenuItem onClick={() => changeStatus("VERIFIED")}>
          <span className="size-1.5 rounded-full bg-success" />
          Mark verified
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => changeStatus("DISPUTED")}>
          <span className="size-1.5 rounded-full bg-info" />
          Mark disputed
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => changeStatus("FAILED")}>
          <span className="size-1.5 rounded-full bg-error" />
          Mark failed
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => changeStatus("REFUNDED")}>
          <span className="size-1.5 rounded-full bg-muted-foreground" />
          Mark refunded
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onView}>
          <Eye className="size-3.5" />
          View detail
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function RowDetail({ txn }: { txn: TransactionRow }) {
  const rawBody =
    txn.rawSmsBody || txn.rawNotificationBody || "(no raw body captured)";
  const logs: { at?: string; event?: string; detail?: string }[] =
    Array.isArray(txn.logs) ? txn.logs : [];

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {/* Raw body */}
      <div className="space-y-2">
        <h4 className="text-[10px] uppercase tracking-wider text-muted-foreground">
          Raw {txn.captureMethod.toLowerCase()} body
        </h4>
        <pre className="overflow-x-auto rounded-md border border-border bg-secondary/40 p-3 text-mono text-xs leading-relaxed text-foreground scrollbar-thin">
          {rawBody}
        </pre>
        <h4 className="mt-4 text-[10px] uppercase tracking-wider text-muted-foreground">
          Webhook delivery
        </h4>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <Badge
            variant="outline"
            className={
              txn.webhookDelivered
                ? "border-success/30 bg-success/10 text-success"
                : "border-error/30 bg-error/10 text-error"
            }
          >
            {txn.webhookDelivered ? "Delivered" : "Not delivered"}
          </Badge>
          <span className="text-muted-foreground">
            Attempts: <span className="text-mono text-foreground">{txn.webhookAttempts}</span>
          </span>
          {txn.webhookResponseCode !== null &&
            txn.webhookResponseCode !== undefined && (
              <span className="text-muted-foreground">
                Last response:{" "}
                <span className="text-mono text-foreground">
                  {txn.webhookResponseCode}
                </span>
              </span>
            )}
        </div>
      </div>

      {/* Logs */}
      <div className="space-y-2">
        <h4 className="text-[10px] uppercase tracking-wider text-muted-foreground">
          Audit log ({logs.length})
        </h4>
        <div className="max-h-64 space-y-1.5 overflow-y-auto scrollbar-thin">
          {logs.length === 0 ? (
            <p className="text-xs text-muted-foreground">No log entries.</p>
          ) : (
            logs.map((l, i) => (
              <div
                key={i}
                className="rounded-md border border-border bg-secondary/30 px-3 py-2 text-xs"
              >
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-foreground">
                    {l.event || "EVENT"}
                  </span>
                  {l.at && (
                    <span className="text-mono text-[10px] text-muted-foreground">
                      {formatDateTime(l.at)}
                    </span>
                  )}
                </div>
                {l.detail && (
                  <p className="mt-1 text-muted-foreground">{l.detail}</p>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
