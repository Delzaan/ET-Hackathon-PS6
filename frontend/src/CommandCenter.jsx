import React, { useState, useEffect, useRef } from "react";

/**
 * CommandCenter.jsx — Section 7: Aggregate "Command Center" Mock Dashboard
 * ---------------------------------------------------------------------
 * IMPORTANT: this entire component runs on hardcoded/randomized sample
 * data. There is no real aggregation pipeline behind it — no database
 * collecting real classify() calls over time. It exists purely to give a
 * law-enforcement command-center FEEL for the recording, at near-zero
 * backend cost, per the Section 7 spec.
 *
 * The ticking counters are cosmetic (setInterval nudging numbers upward)
 * to read as "live" on camera. Label this clearly as illustrative in your
 * pitch/deck — don't imply it's real law-enforcement data, since judges
 * may ask and the honest answer protects your credibility on the false
 * -positive/rigor claims made elsewhere in the project.
 * ---------------------------------------------------------------------
 */

// ---------------------------------------------------------------------
// MOCK STATS — matches the mock_stats.json shape from the spec doc.
// Static "as-of" baseline the ticking counters animate upward from.
// ---------------------------------------------------------------------
const BASE_STATS = {
  total_detected_today: 47,
  by_category: {
    impersonation_claim: 22,
    payment_demand: 18,
    urgency_pressure: 30,
    isolation_instruction: 14,
    secrecy_request: 6,
    video_call_coercion: 9,
  },
  top_regions: [
    { name: "Delhi NCR", count: 15 },
    { name: "Mumbai", count: 12 },
    { name: "Bengaluru", count: 9 },
    { name: "Hyderabad", count: 6 },
    { name: "Pune", count: 5 },
  ],
};

const CATEGORY_COLOR = {
  impersonation_claim: "#E5484D",
  urgency_pressure: "#F2A93B",
  isolation_instruction: "#F2A93B",
  payment_demand: "#E5484D",
  secrecy_request: "#3EC1D3",
  video_call_coercion: "#E5484D",
};

// ---------------------------------------------------------------------
// COUNTER — animates a number ticking up to a target value, used for the
// headline stat so it reads as "live" without needing a real feed.
// ---------------------------------------------------------------------
function TickingCounter({ value }) {
  const [display, setDisplay] = useState(value);
  const prevValue = useRef(value);

  useEffect(() => {
    if (value === prevValue.current) return;
    const start = prevValue.current;
    const end = value;
    const duration = 500;
    const startTime = performance.now();

    function step(now) {
      const progress = Math.min((now - startTime) / duration, 1);
      setDisplay(Math.round(start + (end - start) * progress));
      if (progress < 1) requestAnimationFrame(step);
    }
    requestAnimationFrame(step);
    prevValue.current = value;
  }, [value]);

  return <>{display}</>;
}

// ---------------------------------------------------------------------
// BAR CHART — simple custom SVG bars, no charting library needed for one
// chart of six categories. Keeps this component dependency-free.
// ---------------------------------------------------------------------
function CategoryBarChart({ data }) {
  const entries = Object.entries(data);
  const max = Math.max(...entries.map(([, v]) => v));

  return (
    <div className="flex flex-col gap-3">
      {entries.map(([category, count]) => (
        <div key={category} className="flex items-center gap-3">
          <div className="w-40 shrink-0 font-mono text-[11px] text-[#8A97A5] uppercase truncate">
            {category.replace(/_/g, " ")}
          </div>
          <div className="flex-1 h-5 bg-[#0A0E13] rounded overflow-hidden border border-[#1D2733]">
            <div
              className="h-full rounded transition-all duration-700 ease-out"
              style={{
                width: `${(count / max) * 100}%`,
                backgroundColor: CATEGORY_COLOR[category] || "#3EC1D3",
                opacity: 0.75,
              }}
            />
          </div>
          <div className="w-8 shrink-0 font-mono text-xs text-[#E7ECF1] text-right">
            {count}
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------
// REGION LIST — ranked bar list for "top regions", reuses the same
// bar-list visual language as the category chart for consistency.
// ---------------------------------------------------------------------
function RegionList({ regions }) {
  const max = Math.max(...regions.map((r) => r.count));
  return (
    <div className="flex flex-col gap-2.5">
      {regions.map((region, i) => (
        <div key={region.name} className="flex items-center gap-3">
          <div className="w-5 font-mono text-[11px] text-[#5A6472]">{i + 1}</div>
          <div className="w-24 shrink-0 font-mono text-[12px] text-[#E7ECF1] truncate">
            {region.name}
          </div>
          <div className="flex-1 h-3 bg-[#0A0E13] rounded-full overflow-hidden border border-[#1D2733]">
            <div
              className="h-full bg-[#3EC1D3] opacity-60 rounded-full transition-all duration-700 ease-out"
              style={{ width: `${(region.count / max) * 100}%` }}
            />
          </div>
          <div className="w-6 shrink-0 font-mono text-[11px] text-[#8A97A5] text-right">
            {region.count}
          </div>
        </div>
      ))}
    </div>
  );
}

// ---------------------------------------------------------------------
// MAIN COMMAND CENTER
// ---------------------------------------------------------------------
export default function CommandCenter() {
  const [stats, setStats] = useState(BASE_STATS);
  const [lastUpdated, setLastUpdated] = useState(new Date());

  // Cosmetic-only tick: every few seconds, nudge one random category (and
  // the total) up by 1, purely so the screen doesn't look frozen during
  // the recording. No real detection events drive this.
  useEffect(() => {
    const interval = setInterval(() => {
      setStats((prev) => {
        const categories = Object.keys(prev.by_category);
        const bumpCategory = categories[Math.floor(Math.random() * categories.length)];
        return {
          ...prev,
          total_detected_today: prev.total_detected_today + 1,
          by_category: {
            ...prev.by_category,
            [bumpCategory]: prev.by_category[bumpCategory] + 1,
          },
        };
      });
      setLastUpdated(new Date());
    }, 4000);
    return () => clearInterval(interval);
  }, []);

  const timeString = lastUpdated.toLocaleTimeString("en-IN", { hour12: false });

  return (
    <div className="min-h-screen bg-[#0A0E13] text-[#E7ECF1] p-6 md:p-10">
      <div className="max-w-5xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-6 border-b border-[#1D2733] pb-4">
          <div>
            <div className="font-mono text-[10px] tracking-[0.3em] text-[#3EC1D3] uppercase mb-1">
              PS6 · Digital Public Safety
            </div>
            <h1 className="font-mono text-xl md:text-2xl font-bold tracking-tight">
              Fraud Detection Command Center
            </h1>
          </div>
          <div className="text-right">
            <div className="flex items-center gap-2 font-mono text-xs text-[#3EC1D3] justify-end">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#3EC1D3] opacity-60" />
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#3EC1D3]" />
              </span>
              LIVE
            </div>
            <div className="font-mono text-[10px] text-[#5A6472] mt-1">Updated {timeString}</div>
          </div>
        </div>

        {/* Illustrative-data disclaimer — deliberately visible, not hidden
            in fine print, per the spec's instruction to label this clearly. */}
        <div className="mb-6 px-3 py-2 rounded border border-[#F2A93B33] bg-[#F2A93B0d] font-mono text-[11px] text-[#F2A93B]">
          ⚠ Illustrative sample data for demo purposes — not connected to real law-enforcement systems.
        </div>

        {/* Headline stat */}
        <div className="bg-[#131A22] border border-[#1D2733] rounded-lg p-6 mb-6 flex items-end justify-between">
          <div>
            <div className="font-mono text-[10px] tracking-[0.2em] text-[#8A97A5] uppercase mb-2">
              Scam Attempts Detected Today
            </div>
            <div className="font-mono text-5xl font-bold text-[#E5484D] tabular-nums">
              <TickingCounter value={stats.total_detected_today} />
            </div>
          </div>
          <div className="font-mono text-[11px] text-[#8A97A5] text-right">
            Across {stats.top_regions.length} monitored regions
          </div>
        </div>

        <div className="grid md:grid-cols-2 gap-6">
          {/* Category breakdown */}
          <div className="bg-[#131A22] border border-[#1D2733] rounded-lg p-5">
            <div className="font-mono text-[10px] tracking-[0.2em] text-[#8A97A5] uppercase mb-4">
              Detections by Pattern Category
            </div>
            <CategoryBarChart data={stats.by_category} />
          </div>

          {/* Top regions */}
          <div className="bg-[#131A22] border border-[#1D2733] rounded-lg p-5">
            <div className="font-mono text-[10px] tracking-[0.2em] text-[#8A97A5] uppercase mb-4">
              Top Regions by Volume
            </div>
            <RegionList regions={stats.top_regions} />
          </div>
        </div>
      </div>
    </div>
  );
}
