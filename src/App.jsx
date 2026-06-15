import { useState } from "react";
import Sidebar from "./components/Sidebar.jsx";
import GammaTab from "./components/GammaTab.jsx";
import MoodleTab from "./components/MoodleTab.jsx";
import SkillsTab from "./components/SkillsTab.jsx";
import ADATab from "./components/ADATab.jsx";

const TAB_META = {
  gamma:  { title: "SOP → Gamma Prompts",   sub: "Generate card-by-card presentation prompts from your SOP" },
  moodle: { title: "SOP → Moodle Builder",  sub: "Build a restore-ready .mbz backup from your SOP and a donor course" },
  skills: { title: "Skill Intelligence",     sub: "Extract ranked skills from job postings and identify curriculum gaps" },
  ada:    { title: "ADA Accessibility Audit", sub: "Check ZTE web pages for WCAG 2.1 Level A compliance" },
};

export default function App() {
  const [tab, setTab] = useState("gamma");
  const meta = TAB_META[tab];

  return (
    <>
      <Sidebar tab={tab} setTab={setTab} />
      <div className="main">
        <header className="topbar">
          <div>
            <div className="topbar-title">{meta.title}</div>
            <div className="topbar-sub">{meta.sub}</div>
          </div>
        </header>
        {tab === "gamma"  && <GammaTab />}
        {tab === "moodle" && <MoodleTab />}
        {tab === "skills" && <SkillsTab />}
        {tab === "ada"    && <ADATab />}
      </div>
    </>
  );
}
