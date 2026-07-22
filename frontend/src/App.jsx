import { useState } from "react";
import RiskDashboard from "./RiskDashboard";
import FraudShieldChat from "./FraudShieldChat";
import CommandCenter from "./CommandCenter";
import LiveCapture from "./LiveCapture";

const TABS = {
  dashboard: RiskDashboard,
  chat: FraudShieldChat,
  command: CommandCenter,
  live: LiveCapture,
};

export default function App() {
  const [tab, setTab] = useState("dashboard");
  const ActiveComponent = TABS[tab];

  return (
    <div>
      <div style={{ display: "flex", gap: 8, padding: 12, background: "#0A0E13" }}>
        {Object.keys(TABS).map((key) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            style={{
              fontFamily: "monospace",
              fontSize: 12,
              padding: "8px 14px",
              borderRadius: 6,
              border: "1px solid #1D2733",
              background: tab === key ? "#3EC1D31a" : "transparent",
              color: tab === key ? "#3EC1D3" : "#8A97A5",
              cursor: "pointer",
            }}
          >
            {key}
          </button>
        ))}
      </div>
      <ActiveComponent />
    </div>
  );
}