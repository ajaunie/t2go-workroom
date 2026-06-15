import { useState, useEffect } from "react";
import { IconGamma, IconMoodle, IconTrend, IconAda, IconClock, IconLogin, IconLogout, Spinner } from "../Icons.jsx";

const WOLFTIME = "https://mypack.ncsu.edu/portal/apps/timeclock";

function ClockBar() {
  const [state, setState] = useState(() => {
    try { return JSON.parse(localStorage.getItem("t2go_clocked") || "null"); } catch { return null; }
  });
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setTick(n => n + 1), 30000);
    return () => clearInterval(t);
  }, []);

  const save = v => { setState(v); try { localStorage.setItem("t2go_clocked", JSON.stringify(v)); } catch {} };

  const elapsed = () => {
    if (!state?.in) return "";
    const ms = Date.now() - new Date(state.in).getTime();
    const h = Math.floor(ms / 3600000), m = Math.floor((ms % 3600000) / 60000);
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  };

  const inTime = state?.in ? new Date(state.in).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : null;

  return (
    <div className="clock-bar">
      <div className="clock-bar-status">
        <span className={`clock-dot ${state ? "in" : "out"}`} />
        <span style={{ color: state ? "#6BCB77" : "#FF6B6B", fontFamily: "var(--mono)", fontSize: 11 }}>
          {state ? `In since ${inTime} · ${elapsed()}` : "Not clocked in"}
        </span>
      </div>
      {state ? (
        <button className="btn btn-ghost btn-sm" style={{ width: "100%", justifyContent: "center", gap: 6 }}
          onClick={() => { save(null); window.open(WOLFTIME, "_blank"); }}>
          <IconLogout size={13} /> Clock out → WolfTime
        </button>
      ) : (
        <button className="btn btn-sm" style={{ width: "100%", justifyContent: "center", background: "var(--red)", color: "#fff", gap: 6 }}
          onClick={() => { save({ in: new Date().toISOString() }); window.open(WOLFTIME, "_blank"); }}>
          <IconLogin size={13} /> Clock in → WolfTime
        </button>
      )}
    </div>
  );
}

export default function Sidebar({ tab, setTab }) {
  const nav = [
    { id: "gamma",  label: "Gamma Prompts",    icon: IconGamma,   group: "course" },
    { id: "moodle", label: "Moodle Builder",   icon: IconMoodle,  group: "course" },
    { id: "skills", label: "Skill Intelligence", icon: IconTrend, group: "research" },
    { id: "ada",    label: "ADA Checker",       icon: IconAda,     group: "quality" },
  ];

  const groups = [
    { key: "course",   label: "Course Tools" },
    { key: "research", label: "Research" },
    { key: "quality",  label: "Quality" },
  ];

  return (
    <aside className="sidebar">
      {/* Brand */}
      <div className="sidebar-brand">
        <div className="ncstate-badge">NC State · ZTE</div>
        <div className="app-name">The Workroom</div>
        <div className="app-subtitle">T2Go · OASIS</div>
      </div>

      {/* Navigation */}
      {groups.map(g => {
        const items = nav.filter(n => n.group === g.key);
        return (
          <div className="sidebar-section" key={g.key}>
            <div className="sidebar-section-label">{g.label}</div>
            {items.map(item => (
              <button
                key={item.id}
                className={`nav-item ${tab === item.id ? "active" : ""}`}
                onClick={() => setTab(item.id)}
              >
                <item.icon size={16} className="icon" />
                {item.label}
              </button>
            ))}
          </div>
        );
      })}

      {/* Clock */}
      <ClockBar />
    </aside>
  );
}
