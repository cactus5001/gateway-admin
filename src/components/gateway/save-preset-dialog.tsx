"use client";

import { useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Bookmark, BookmarkCheck } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { useTxnPresetStore, type TxnFilters } from "@/lib/stores/txn-presets";

interface SavePresetDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: "create" | "rename";
  initialName?: string;
  presetId?: string;
  currentFilters: TxnFilters;
  onSaved: (id: string) => void;
}

const MAX_NAME = 40;

/**
 * Compact, read-only preview of a `TxnFilters` object rendered as a row of
 * badges. Each badge only appears when the corresponding filter is non-default.
 */
function FilterBadges({ filters }: { filters: TxnFilters }) {
  const badges: string[] = [];
  if (filters.platform && filters.platform !== "ALL") badges.push(filters.platform);
  if (filters.status && filters.status !== "ALL") badges.push(filters.status);
  if (filters.sender) badges.push(`from ${filters.sender}`);
  if (filters.q) badges.push(`txn: ${filters.q}`);
  if (filters.minAmount) badges.push(`min ৳${filters.minAmount}`);
  if (filters.maxAmount) badges.push(`max ৳${filters.maxAmount}`);
  if (filters.from) badges.push(`since ${filters.from}`);
  if (filters.to) badges.push(`until ${filters.to}`);
  if (filters.deviceId && filters.deviceId !== "ALL") {
    const short = filters.deviceId.slice(0, 8);
    badges.push(`device ${short}`);
  }

  if (badges.length === 0) {
    return (
      <p className="text-xs text-muted-foreground">
        No active filters — this preset will reset to the default view.
      </p>
    );
  }
  return (
    <div className="flex flex-wrap gap-1.5">
      {badges.map((b, i) => (
        <Badge
          key={`${i}-${b}`}
          variant="outline"
          className="border-border bg-secondary/60 text-[11px] font-medium text-foreground"
        >
          {b}
        </Badge>
      ))}
    </div>
  );
}

export function SavePresetDialog({
  open,
  onOpenChange,
  mode,
  initialName = "",
  presetId,
  currentFilters,
  onSaved,
}: SavePresetDialogProps) {
  const addPreset = useTxnPresetStore((s) => s.addPreset);
  const updatePreset = useTxnPresetStore((s) => s.updatePreset);

  const [name, setName] = useState(initialName);

  // Re-seed the input whenever the dialog opens or the seeded name changes.
  // Done in render (the React-recommended derived-state pattern) rather than
  // an effect so we don't trigger cascading renders.
  const [prevOpen, setPrevOpen] = useState(open);
  const [prevInitial, setPrevInitial] = useState(initialName);
  if (open !== prevOpen || (open && initialName !== prevInitial)) {
    setPrevOpen(open);
    if (open) {
      setPrevInitial(initialName);
      setName(initialName);
    }
  }

  const trimmed = name.trim();
  const canSave = trimmed.length > 0;

  function handleSave() {
    if (!canSave) return;
    if (mode === "create") {
      const preset = addPreset(trimmed, currentFilters);
      onSaved(preset.id);
      toast.success("Preset saved.");
    } else if (mode === "rename" && presetId) {
      updatePreset(presetId, trimmed, currentFilters);
      onSaved(presetId);
      toast.success("Preset updated.");
    }
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: "easeOut" }}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {mode === "create" ? (
                <Bookmark className="size-4 text-info" />
              ) : (
                <BookmarkCheck className="size-4 text-info" />
              )}
              {mode === "create"
                ? "Save current filters as preset"
                : "Rename preset"}
            </DialogTitle>
            <DialogDescription>
              {mode === "create"
                ? "Name this filter combination to recall it later."
                : "Update the name and filters saved in this preset."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label htmlFor="preset-name" className="text-xs">
                  Preset name
                </Label>
                <span className="text-[10px] text-mono text-muted-foreground">
                  {name.length}/{MAX_NAME}
                </span>
              </div>
              <Input
                id="preset-name"
                autoFocus
                value={name}
                maxLength={MAX_NAME}
                placeholder="e.g. bKash verified · last 7d"
                onChange={(e) => setName(e.target.value.slice(0, MAX_NAME))}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && canSave) {
                    e.preventDefault();
                    handleSave();
                  }
                }}
              />
            </div>

            <div className="space-y-2">
              <Label className="text-xs">Preview</Label>
              <div className="rounded-lg border border-border bg-secondary/30 p-3 shadow-inner-glow">
                <FilterBadges filters={currentFilters} />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={!canSave}>
              {mode === "create" ? "Save preset" : "Update preset"}
            </Button>
          </DialogFooter>
        </motion.div>
      </DialogContent>
    </Dialog>
  );
}
