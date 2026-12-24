import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  BatteryCharging,
  BatteryFull,
  BatteryWarning,
  Clock,
  TrendingDown,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import { DeliveryGpsMarkerIcon } from '../types/commerce';

export type BatteryHistoryFilter = 'all' | 'charging' | 'discharging';

export interface BatteryHistoryPoint {
  index: number;
  hourOffset: number;
  timeLabel: string;
  levelPercent: number;
  deltaPercent: number;
  mode: 'charging' | 'discharging' | 'critical';
  eventNote: string;
}

interface RiderBatteryHistoryModalProps {
  riderId: string;
  riderName: string;
  riderVehicle: string;
  markerIcon: DeliveryGpsMarkerIcon;
  currentBatteryPercent: number;
  isHubCharging: boolean;
  chargeSpeedMultiplier: number;
  onClose: () => void;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function build24hBatteryHistory(
  riderId: string,
  markerIcon: DeliveryGpsMarkerIcon,
  currentBatteryPercent: number,
  isHubCharging: boolean,
  chargeSpeedMultiplier: number,
): BatteryHistoryPoint[] {
  const seed = hashSeed(`${riderId}:${markerIcon}`);
  const now = new Date();

  // Realistic 24-hour multi-shift profile (-23h -> 0h Now):
  // Overnight hub charge -> morning delivery wave -> midday hub dock -> afternoon shift -> live reading
  const drainScale = markerIcon === 'drone' ? 1.18 : markerIcon === 'scooter' ? 1.04 : 0.92;
  const jitter = (idx: number) => ((seed >> (idx % 16)) & 7) - 3;

  const baseCurve = [
    44, // -23h end of prior evening shift
    61, // -22h overnight hub dock start
    79, // -21h overnight hub charge
    94, // -20h overnight charge
    100, // -19h topped off
    100, // -18h standby at hub
    97, // -17h pre-dawn standby
    88, // -16h early dispatch start
    74, // -15h route wave 1
    59, // -14h route wave 1
    42, // -13h route wave 2
    28, // -12h peak lunch rush
    18, // -11h critical dip (<20%)
    45, // -10h midday hub fast-charge
    76, // -9h midday hub charge
    93, // -8h recharged for afternoon shift
    82, // -7h afternoon dispatch
    69, // -6h afternoon route
    55, // -5h evening route
    41, // -4h evening wave
    29, // -3h late deliveries
    56, // -2h hub top-up
    74, // -1h ready / active
    currentBatteryPercent, // 0h live reading
  ];

  const points: BatteryHistoryPoint[] = [];

  for (let i = 0; i < 24; i++) {
    const hourOffset = i - 23;
    const slotDate = new Date(now.getTime() + hourOffset * 3600 * 1000);
    const timeLabel =
      i === 23
        ? 'Now'
        : slotDate.toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
          });

    let level =
      i === 23
        ? currentBatteryPercent
        : Math.max(11, Math.min(100, Math.round(baseCurve[i] * (i >= 15 && i < 21 ? 1 / drainScale : 1) + jitter(i))));

    // Keep intentional overnight top-off realistic
    if (i === 4 || i === 5) level = 100;
    if (i === 12) level = Math.min(19, Math.max(12, 16 + (seed % 3)));
    if (i === 23) level = currentBatteryPercent;

    const prevLevel = i === 0 ? 34 : points[i - 1].levelPercent;
    const delta = level - prevLevel;

    let mode: BatteryHistoryPoint['mode'] = 'discharging';
    if (i === 23) {
      mode = isHubCharging ? 'charging' : level < 20 ? 'critical' : 'discharging';
    } else if (delta > 3 || (i >= 1 && i <= 4) || i === 13 || i === 14 || i === 21 || i === 22) {
      mode = 'charging';
    } else if (level < 20) {
      mode = 'critical';
    }

    let eventNote = 'Active route telemetry';
    if (i === 23) {
      eventNote = isHubCharging
        ? `Live: Docked at Delivery Hub (${chargeSpeedMultiplier}x speed)`
        : level < 20
          ? 'Live: Critical Low Battery Alert (<20%)'
          : 'Live: On-route GPS tracking active';
    } else if (i >= 1 && i <= 4) {
      eventNote = i === 4 ? 'Overnight hub charge completed (100%)' : 'Overnight Delivery Hub charging';
    } else if (i === 5 || i === 6) {
      eventNote = 'Standby at Delivery Hub';
    } else if (i === 12) {
      eventNote = 'Low battery warning (<20%) — queued hub return';
    } else if (i === 13 || i === 14 || i === 21 || i === 22) {
      eventNote = 'Hub Charging Station rapid top-up';
    } else if (delta <= -14) {
      eventNote = 'High-load expressway delivery leg';
    }

    points.push({
      index: i,
      hourOffset,
      timeLabel,
      levelPercent: level,
      deltaPercent: delta,
      mode,
      eventNote,
    });
  }

  return points;
}

export function RiderBatteryHistoryModal({
  riderId,
  riderName,
  riderVehicle,
  markerIcon,
  currentBatteryPercent,
  isHubCharging,
  chargeSpeedMultiplier,
  onClose,
}: RiderBatteryHistoryModalProps) {
  const [filterMode, setFilterMode] = useState<BatteryHistoryFilter>('all');
  const [activeIndex, setActiveIndex] = useState<number>(23);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const points = useMemo(
    () =>
      build24hBatteryHistory(
        riderId,
        markerIcon,
        currentBatteryPercent,
        isHubCharging,
        chargeSpeedMultiplier,
      ),
    [riderId, markerIcon, currentBatteryPercent, isHubCharging, chargeSpeedMultiplier],
  );

  const summary = useMemo(() => {
    const levels = points.map((p) => p.levelPercent);
    const peak = Math.max(...levels);
    const lowest = Math.min(...levels);
    let chargeSessions = 0;
    let totalDischarge = 0;
    let dischargeCount = 0;

    points.forEach((p, idx) => {
      if (p.mode === 'charging' && (idx === 0 || points[idx - 1].mode !== 'charging')) {
        chargeSessions++;
      }
      if (p.deltaPercent < 0) {
        totalDischarge += Math.abs(p.deltaPercent);
        dischargeCount++;
      }
    });

    const avgDrain = dischargeCount > 0 ? (totalDischarge / dischargeCount).toFixed(1) : '0.0';
    return { peak, lowest, chargeSessions, avgDrain };
  }, [points]);

  // SVG chart geometry (viewBox 640 x 220)
  const chartW = 640;
  const chartH = 220;
  const padL = 38;
  const padR = 16;
  const padT = 16;
  const padB = 30;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const getX = (idx: number) => padL + (idx / 23) * plotW;
  const getY = (pct: number) => padT + ((100 - Math.max(0, Math.min(100, pct))) / 100) * plotH;

  const areaPath = useMemo(() => {
    if (points.length === 0) return '';
    const lineCoords = points.map((p) => `${getX(p.index).toFixed(1)},${getY(p.levelPercent).toFixed(1)}`);
    const baselineY = (padT + plotH).toFixed(1);
    return `M ${getX(0).toFixed(1)},${baselineY} L ${lineCoords.join(' L ')} L ${getX(23).toFixed(1)},${baselineY} Z`;
  }, [points]);

  const thresholdY = getY(20);
  const selectedPoint = points[activeIndex] ?? points[23];

  const isHighlighted = (pt: BatteryHistoryPoint) => {
    if (filterMode === 'all') return true;
    if (filterMode === 'charging') return pt.mode === 'charging';
    return pt.mode === 'discharging' || pt.mode === 'critical';
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rider-battery-history-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 bg-stone-950/55 backdrop-blur-xs flex items-center justify-center p-4"
    >
      <div className="w-full max-w-3xl bg-white border border-stone-200 rounded-2xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="px-5 py-4 border-b border-stone-200 flex flex-wrap items-center justify-between gap-3 bg-stone-50/70">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                isHubCharging
                  ? 'bg-emerald-900 text-white'
                  : currentBatteryPercent < 20
                    ? 'bg-rose-600 text-white'
                    : 'bg-stone-900 text-white'
              }`}
            >
              {isHubCharging ? (
                <BatteryCharging className="w-4.5 h-4.5 text-emerald-300" />
              ) : currentBatteryPercent < 20 ? (
                <BatteryWarning className="w-4.5 h-4.5" />
              ) : (
                <Activity className="w-4.5 h-4.5" />
              )}
            </div>
            <div className="min-w-0">
              <h3
                id="rider-battery-history-title"
                className="text-sm font-bold text-stone-900 truncate"
              >
                24-Hour Battery Discharge &amp; Charging History
              </h3>
              <p className="text-xs text-stone-500 truncate">
                {riderName} ({riderVehicle}) · Current:{' '}
                <strong className="text-stone-900 font-mono tabular-nums">
                  {currentBatteryPercent}%
                </strong>
                {isHubCharging ? ` · Charging at Hub (${chargeSpeedMultiplier}x)` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <label className="inline-flex items-center gap-1.5 text-xs text-stone-600">
              <span className="sr-only">Filter battery history view</span>
              <select
                value={filterMode}
                onChange={(e) => setFilterMode(e.target.value as BatteryHistoryFilter)}
                className="px-2.5 py-1.5 text-xs font-medium bg-white border border-stone-200 rounded-lg text-stone-800"
              >
                <option value="all">All 24h Telemetry</option>
                <option value="charging">Charging Sessions</option>
                <option value="discharging">Discharge &amp; Low Alerts</option>
              </select>
            </label>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close battery history modal"
              className="p-1.5 rounded-lg border border-stone-200 bg-white text-stone-600 hover:text-stone-900 hover:bg-stone-100"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {/* Interactive Hover Readout Strip */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5 rounded-xl bg-stone-50 border border-stone-200 text-xs tabular-nums">
            <div className="flex flex-wrap items-center gap-3">
              <span className="inline-flex items-center gap-1.5 font-semibold text-stone-900">
                <Clock className="w-3.5 h-3.5 text-stone-500" />
                {selectedPoint.timeLabel}
              </span>
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded font-mono font-bold text-[11px] ${
                  selectedPoint.mode === 'charging'
                    ? 'bg-emerald-100 text-emerald-900'
                    : selectedPoint.mode === 'critical'
                      ? 'bg-rose-100 text-rose-900'
                      : 'bg-amber-100 text-amber-900'
                }`}
              >
                {selectedPoint.mode === 'charging' ? (
                  <Zap className="w-3 h-3 text-emerald-700" />
                ) : selectedPoint.mode === 'critical' ? (
                  <AlertTriangle className="w-3 h-3 text-rose-700" />
                ) : (
                  <TrendingDown className="w-3 h-3 text-amber-700" />
                )}
                {selectedPoint.levelPercent}%
              </span>
              <span
                className={`font-mono font-semibold ${
                  selectedPoint.deltaPercent >= 0 ? 'text-emerald-700' : 'text-amber-700'
                }`}
              >
                {selectedPoint.deltaPercent >= 0
                  ? `+${selectedPoint.deltaPercent}%/hr`
                  : `${selectedPoint.deltaPercent}%/hr`}
              </span>
            </div>
            <p className="text-[11px] text-stone-600 font-medium">{selectedPoint.eventNote}</p>
          </div>

          {/* 24-Hour Interactive SVG Chart */}
          <div className="relative rounded-xl border border-stone-200 bg-white p-3">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="w-full h-auto block select-none"
              role="img"
              aria-label="24-hour rider battery discharge and charging line chart"
            >
              <defs>
                <linearGradient id="vb-bat-hist-area" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.22" />
                  <stop offset="70%" stopColor="#f59e0b" stopOpacity="0.08" />
                  <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.0" />
                </linearGradient>
              </defs>

              {/* Y-Axis Gridlines */}
              {[0, 25, 50, 75, 100].map((tick) => {
                const y = getY(tick);
                return (
                  <g key={tick}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={chartW - padR}
                      y2={y}
                      stroke="#e7e5e4"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 6}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-stone-400 text-[9px] font-mono"
                    >
                      {tick}%
                    </text>
                  </g>
                );
              })}

              {/* Critical 20% Threshold Line */}
              <line
                x1={padL}
                y1={thresholdY}
                x2={chartW - padR}
                y2={thresholdY}
                stroke="#ef4444"
                strokeWidth="1.2"
                strokeDasharray="4 4"
              />
              <text
                x={chartW - padR - 4}
                y={thresholdY - 4}
                textAnchor="end"
                className="fill-rose-600 text-[9px] font-semibold"
              >
                20% Low Alert Threshold
              </text>

              {/* Shaded Area */}
              <path d={areaPath} fill="url(#vb-bat-hist-area)" />

              {/* Color-coded Line Segments */}
              {points.slice(1).map((pt, idx) => {
                const prev = points[idx];
                const activeSeg = isHighlighted(pt) || isHighlighted(prev);
                const strokeColor =
                  pt.mode === 'charging'
                    ? '#059669'
                    : pt.mode === 'critical' || prev.mode === 'critical'
                      ? '#dc2626'
                      : '#d97706';

                return (
                  <line
                    key={pt.index}
                    x1={getX(prev.index)}
                    y1={getY(prev.levelPercent)}
                    x2={getX(pt.index)}
                    y2={getY(pt.levelPercent)}
                    stroke={strokeColor}
                    strokeWidth={activeSeg ? 2.6 : 1.5}
                    strokeLinecap="round"
                    opacity={activeSeg ? 1 : 0.2}
                  />
                );
              })}

              {/* Selected Hour Vertical Crosshair */}
              <line
                x1={getX(selectedPoint.index)}
                y1={padT}
                x2={getX(selectedPoint.index)}
                y2={padT + plotH}
                stroke="#1c1917"
                strokeWidth="1"
                strokeDasharray="3 3"
                opacity="0.45"
              />

              {/* X-Axis Hour Labels every 4 hours + Now */}
              {points
                .filter((p) => p.index % 4 === 0 || p.index === 23)
                .map((p) => (
                  <text
                    key={`x-${p.index}`}
                    x={getX(p.index)}
                    y={chartH - 8}
                    textAnchor={p.index === 23 ? 'end' : p.index === 0 ? 'start' : 'middle'}
                    className="fill-stone-500 text-[9px] font-mono"
                  >
                    {p.timeLabel}
                  </text>
                ))}

              {/* Interactive Hourly Data Nodes + Wide Hover Columns */}
              {points.map((pt) => {
                const cx = getX(pt.index);
                const cy = getY(pt.levelPercent);
                const isSelected = pt.index === activeIndex;
                const lit = isHighlighted(pt);
                const dotFill =
                  pt.mode === 'charging'
                    ? '#059669'
                    : pt.mode === 'critical'
                      ? '#dc2626'
                      : '#d97706';

                return (
                  <g key={pt.index}>
                    <rect
                      x={cx - plotW / 46}
                      y={padT}
                      width={plotW / 23}
                      height={plotH}
                      fill="transparent"
                      className="cursor-pointer"
                      onMouseEnter={() => setActiveIndex(pt.index)}
                      onClick={() => setActiveIndex(pt.index)}
                    />
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSelected ? 5 : lit ? 3 : 2.2}
                      fill={isSelected ? '#ffffff' : dotFill}
                      stroke={dotFill}
                      strokeWidth={isSelected ? 2.5 : 1}
                      opacity={lit || isSelected ? 1 : 0.25}
                      className="pointer-events-none transition-all duration-100"
                    />
                  </g>
                );
              })}
            </svg>

            <div className="mt-2 pt-2 border-t border-stone-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
                  Hub Charging
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-amber-600" />
                  Route Discharge
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-red-600" />
                  Critical (&lt;20%)
                </span>
              </div>
              <span>Hover or tap any hour to inspect telemetry</span>
            </div>
          </div>

          {/* 4 Summary Metrics */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 tabular-nums">
            <div className="rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2.5">
              <p className="text-[11px] text-stone-500 flex items-center gap-1">
                <BatteryFull className="w-3.5 h-3.5 text-emerald-700" />
                24h Peak Charge
              </p>
              <p className="text-base font-bold text-stone-900 mt-0.5">{summary.peak}%</p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2.5">
              <p className="text-[11px] text-stone-500 flex items-center gap-1">
                <BatteryWarning className="w-3.5 h-3.5 text-rose-600" />
                24h Lowest Level
              </p>
              <p className="text-base font-bold text-rose-700 mt-0.5">{summary.lowest}%</p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2.5">
              <p className="text-[11px] text-stone-500 flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5 text-emerald-700" />
                Hub Charge Cycles
              </p>
              <p className="text-base font-bold text-stone-900 mt-0.5">{summary.chargeSessions}</p>
            </div>
            <div className="rounded-xl border border-stone-200 bg-stone-50/70 px-3 py-2.5">
              <p className="text-[11px] text-stone-500 flex items-center gap-1">
                <TrendingDown className="w-3.5 h-3.5 text-amber-600" />
                Avg Drain Rate
              </p>
              <p className="text-base font-bold text-stone-900 mt-0.5">-{summary.avgDrain}%/hr</p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
