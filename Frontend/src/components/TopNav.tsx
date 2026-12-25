import { useState, useRef, useEffect } from "react";
import {
  Activity,
  Cpu,
  Layers,
  ListChecks,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Send,
  Settings,
  Wifi,
  WifiOff,
  Check,
  Sparkles,
} from "lucide-react";
import type { ActiveTab } from "../lib/types";
import { getApiUrl, setApiUrl } from "../lib/api";

interface TopNavProps {
  activeTab: ActiveTab;
  onTabChange: (tab: ActiveTab) => void;
  mode: "live" | "demo" | "offline";
  autoRefresh: boolean;
  onToggleAutoRefresh: () => void;
  onManualRefresh: () => void;
  isRefreshing: boolean;
  onSwitchMode: (mode: "live" | "demo") => void;
  onApiUrlSaved: () => void;
}

const TABS: Array<{ id: ActiveTab; label: string; icon: typeof Activity }> = [
  { id: "overview", label: "Overview", icon: Activity },
  { id: "jobs", label: "Jobs", icon: ListChecks },
  { id: "enqueue", label: "Enqueue", icon: Send },
  { id: "architecture", label: "Architecture", icon: Layers },
];

export function TopNav({
  activeTab,
  onTabChange,
  mode,
  autoRefresh,
  onToggleAutoRefresh,
  onManualRefresh,
  isRefreshing,
  onSwitchMode,
  onApiUrlSaved,
}: TopNavProps) {
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [urlInput, setUrlInput] = useState(() => getApiUrl());
  const [savedNotice, setSavedNotice] = useState(false);
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setSettingsOpen(false);
      }
    }
    if (settingsOpen) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [settingsOpen]);

  function handleSaveUrl() {
    setApiUrl(urlInput);
    setSavedNotice(true);
    onApiUrlSaved();
    window.setTimeout(() => {
      setSavedNotice(false);
      setSettingsOpen(false);
    }, 600);
  }

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.07] bg-[#090b10]/80 backdrop-blur-xl">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {/* Brand */}
        <button
          onClick={() => onTabChange("overview")}
          className="group flex items-center gap-2.5 text-left"
        >
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 to-violet-600 shadow-lg shadow-indigo-500/20 ring-1 ring-white/15">
            <Cpu className="h-4 w-4 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold tracking-tight text-white">
                QueueForge
              </span>
              <span className="hidden rounded bg-white/[0.06] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 sm:inline">
                12p · 5:2:1
              </span>
            </div>
            <p className="hidden text-[11px] text-zinc-500 sm:block">
              Distributed Job Queue Control Plane
            </p>
          </div>
        </button>

        {/* Center Tabs */}
        <nav className="order-3 flex w-full items-center gap-1 overflow-x-auto rounded-xl border border-white/[0.06] bg-white/[0.025] p-1 sm:order-2 sm:w-auto">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                onClick={() => onTabChange(id)}
                className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-all sm:flex-initial ${
                  active
                    ? "bg-white/[0.1] text-white shadow-sm ring-1 ring-white/[0.08]"
                    : "text-zinc-400 hover:bg-white/[0.04] hover:text-zinc-200"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="order-2 flex items-center gap-2 sm:order-3">
          {/* Status indicator */}
          <button
            onClick={() => setSettingsOpen((v) => !v)}
            title="Connection settings"
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition ${
              mode === "live"
                ? "border-emerald-500/25 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/15"
                : mode === "demo"
                  ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-300 hover:bg-indigo-500/15"
                  : "border-rose-500/25 bg-rose-500/10 text-rose-300 hover:bg-rose-500/15"
            }`}
          >
            {mode === "live" ? (
              <>
                <Wifi className="h-3 w-3" />
                <span>Live</span>
              </>
            ) : mode === "demo" ? (
              <>
                <Sparkles className="h-3 w-3" />
                <span>Demo</span>
              </>
            ) : (
              <>
                <WifiOff className="h-3 w-3" />
                <span>Offline</span>
              </>
            )}
          </button>

          {/* Auto-poll toggle */}
          <button
            onClick={onToggleAutoRefresh}
            title={autoRefresh ? "Pause auto-refresh (3s)" : "Resume auto-refresh (3s)"}
            className="hidden h-8 w-8 items-center justify-center rounded-lg border border-white/[0.07] bg-white/[0.03] text-zinc-400 transition hover:bg-white/[0.07] hover:text-zinc-200 sm:inline-flex"
          >
            {autoRefresh ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
          </button>

          {/* Manual refresh */}
          <button
            onClick={onManualRefresh}
            title="Refresh now"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.07] bg-white/[0.03] text-zinc-400 transition hover:bg-white/[0.07] hover:text-zinc-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin text-indigo-300" : ""}`} />
          </button>

          {/* Settings popover */}
          <div className="relative" ref={popoverRef}>
            <button
              onClick={() => {
                setUrlInput(getApiUrl());
                setSettingsOpen((v) => !v);
              }}
              title="API settings"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/[0.07] bg-white/[0.03] text-zinc-400 transition hover:bg-white/[0.07] hover:text-zinc-200"
            >
              <Settings className="h-3.5 w-3.5" />
            </button>

            {settingsOpen && (
              <div className="absolute right-0 mt-2 w-80 rounded-xl border border-white/[0.1] bg-[#12151c] p-4 shadow-2xl shadow-black/60">
                <div className="mb-3">
                  <h3 className="text-xs font-semibold text-white">Data Source Settings</h3>
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    Connect to your deployed API or switch to interactive demo mode.
                  </p>
                </div>

                <div className="mb-3 grid grid-cols-2 gap-1.5 rounded-lg bg-white/[0.04] p-1">
                  <button
                    onClick={() => {
                      onSwitchMode("live");
                      setSettingsOpen(false);
                    }}
                    className={`rounded-md py-1.5 text-xs font-medium transition ${
                      mode !== "demo"
                        ? "bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-500/30"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    Live API
                  </button>
                  <button
                    onClick={() => {
                      onSwitchMode("demo");
                      setSettingsOpen(false);
                    }}
                    className={`rounded-md py-1.5 text-xs font-medium transition ${
                      mode === "demo"
                        ? "bg-indigo-500/25 text-indigo-200 ring-1 ring-indigo-500/30"
                        : "text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    Demo Mode
                  </button>
                </div>

                <label className="block text-[11px] font-medium text-zinc-400">
                  Backend API URL
                </label>
                <div className="mt-1.5 flex gap-1.5">
                  <input
                    value={urlInput}
                    onChange={(e) => setUrlInput(e.target.value)}
                    placeholder="http://localhost:3000"
                    className="w-full rounded-lg border border-white/[0.1] bg-[#0a0c10] px-2.5 py-1.5 font-mono text-xs text-zinc-100 placeholder-zinc-600 focus:border-indigo-500/60 focus:outline-none"
                  />
                  <button
                    onClick={handleSaveUrl}
                    className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-indigo-500 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-indigo-400"
                  >
                    {savedNotice ? <Check className="h-3.5 w-3.5" /> : "Save"}
                  </button>
                </div>
                <p className="mt-2 font-mono text-[10px] text-zinc-500">
                  Active: {getApiUrl()}
                </p>
              </div>
            )}
          </div>

          {/* Primary CTA */}
          <button
            onClick={() => onTabChange("enqueue")}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-indigo-500 px-3 text-xs font-medium text-white shadow-lg shadow-indigo-500/20 transition hover:bg-indigo-400"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Enqueue Job</span>
          </button>
        </div>
      </div>
    </header>
  );
}
