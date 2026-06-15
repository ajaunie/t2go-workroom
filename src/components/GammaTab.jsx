import { useState, useRef } from "react";
import { IconFile, IconSparkle, IconCopy, IconDown, IconUp, IconRefresh, IconSettings, IconCheck, Spinner } from "../Icons.jsx";
import { parseSOP, cl } from "../engine.js";

function buildPrompt(mod, courseTitle, { audience, tone, inclVis, introC, sumC }) {
  const lines = []; let n = 1;
  lines.push(`${n++}\nOutline\n`);
  lines.push(`${n++}\n[Module ${mod.number}: ${mod.title}]\n`);
  if (introC) lines.push(`${n++}\nSlide: Module ${mod.number} Overview\n\nContent:\n- This module covers ${mod.title.toLowerCase()}\n- Part of the ${courseTitle} course\n- Estimated time: 15–20 minutes`);
  for (const s of (mod.slides || [])) {
    const p = [`${n++}\nSlide: ${s.title}\n`];
    if (s.bullets.length) { p.push("Content:"); for (const b of s.bullets) p.push(`- ${b}`); }
    if (inclVis && s.visual) p.push(`\nVisual Direction: ${s.visual}`);
    lines.push(p.join("\n"));
  }
  if (mod.video_link) lines.push(`${n++}\nSlide: ${mod.video_title || `Video: ${mod.title}`}\n\nContent:\n- Watch the linked video below\n- Reflect on key concepts\n\n[Video Link: ${mod.video_link}]`);
  if (sumC) { const kp = (mod.slides || []).flatMap(s => s.bullets.slice(0, 1)); lines.push(`${n++}\nSlide: Key Takeaways\n\nContent:\n${kp.slice(0, 4).map(p => `- ${p}`).join("\n")}`); }
  return `GAMMA SETTINGS:\n• Text: Detailed  • Write for: ${audience}\n• Tone: ${tone}  • Language: English (US)  • Mode: Card-by-card\n\n---\n\n${lines.join("\n\n---\n\n")}`;
}

async function aiEnhance(mod, courseTitle) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ model: "claude-sonnet-4-20250514", max_tokens: 1000, messages: [{ role: "user", content: `T2Go NC State micro-credential. Course: "${courseTitle}", Module ${mod.number}: "${mod.title}".\n\nSlides:\n${(mod.slides || []).map(s => `${s.title}: ${s.bullets.join("; ")}`).join("\n")}\n\nSuggest stronger data-driven bullets and better Visual Directions.\n\nJSON only (no markdown): [{"title":"...","enhanced_bullets":["..."],"visual":"..."}]` }] })
  });
  const d = await r.json(), text = (d.content || []).filter(b => b.type === "text").map(b => b.text).join("");
  return JSON.parse(text.replace(/```json|```/g, "").trim());
}

async function generateInGamma(mod, courseTitle, settings, apiKey, enhanced) {
  const em = enhanced[mod.number] ? { ...mod, slides: (mod.slides || []).map((s, i) => enhanced[mod.number][i] ? { ...s, bullets: enhanced[mod.number][i].enhanced_bullets, visual: enhanced[mod.number][i].visual || s.visual } : s) } : mod;
  const full = buildPrompt(em, courseTitle, settings);
  const inputText = full.includes("---\n\n") ? full.slice(full.indexOf("---\n\n") + 5) : full;
  const cr = await fetch("https://public-api.gamma.app/v1.0/generations", {
    method: "POST", headers: { "Content-Type": "application/json", "X-API-KEY": apiKey.trim() },
    body: JSON.stringify({ inputText, textMode: "preserve", cardSplit: "inputTextBreaks", format: "presentation", textOptions: { amount: "detailed", tone: settings.tone, audience: settings.audience, language: "en" }, imageOptions: { source: "webFreeToUse" }, cardOptions: { dimensions: "16x9" } })
  });
  if (!cr.ok) { const e = await cr.json().catch(() => ({})); throw new Error(e.message || `Gamma API error ${cr.status}`); }
  const { generationId } = await cr.json();
  let url = "", n = 0;
  while (n < 30) {
    await new Promise(r => setTimeout(r, 3000));
    const pr = await fetch(`https://public-api.gamma.app/v1.0/generations/${generationId}`, { headers: { "X-API-KEY": apiKey.trim() } });
    if (!pr.ok) break;
    const pd = await pr.json();
    if (pd.status === "completed") { url = pd.url || pd.gammaUrl || pd.editUrl || (pd.gammaId ? `https://gamma.app/docs/${pd.gammaId}` : ""); break; }
    if (pd.status === "failed") throw new Error("Generation failed");
    n++;
  }
  if (!url) throw new Error("Timed out — check Gamma dashboard");
  return url;
}

function CopyBtn({ text, label = "Copy", className = "" }) {
  const [ok, set] = useState(false);
  return (
    <button className={`btn btn-ghost btn-sm ${className}`} onClick={async () => { await navigator.clipboard.writeText(text); set(true); setTimeout(() => set(false), 2000); }}>
      {ok ? <IconCheck size={13} /> : <IconCopy size={13} />} {ok ? "Copied" : label}
    </button>
  );
}

function ModuleCard({ mod, courseTitle, settings, enhanced, onEnhance, isEnhancing, gammaKey, generating, genLink, genError, onGenerate }) {
  const [open, setOpen] = useState(false);
  const em = enhanced ? { ...mod, slides: (mod.slides || []).map((s, i) => enhanced[i] ? { ...s, bullets: enhanced[i].enhanced_bullets, visual: enhanced[i].visual || s.visual } : s) } : mod;
  const prompt = buildPrompt(em, courseTitle, settings);

  return (
    <div className="module-card">
      <div className="module-card-header" onClick={() => setOpen(!open)}>
        <span className="module-num">M{mod.number}</span>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: 14, color: "var(--gray-900)" }}>{mod.title}</div>
          <div style={{ fontSize: 11.5, color: "var(--gray-400)", fontFamily: "var(--mono)", marginTop: 2 }}>
            {(mod.slides || []).length} slides · {mod.video_link ? "video ✓" : "no video"}
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <CopyBtn text={prompt} label="Copy" />
          {gammaKey && (
            genLink
              ? <a href={genLink} target="_blank" rel="noreferrer" className="btn btn-sm btn-green" style={{ textDecoration: "none" }}>Open in Gamma ↗</a>
              : <button className="btn btn-sm btn-purple" disabled={generating === "pending"} onClick={e => { e.stopPropagation(); onGenerate(); }}>
                  {generating === "pending" ? <Spinner size={13} /> : "⚡ Generate"}
                </button>
          )}
          {open ? <IconUp size={15} color="var(--gray-400)" /> : <IconDown size={15} color="var(--gray-400)" />}
        </div>
      </div>
      {genError && <div style={{ padding: "0 18px 12px", fontSize: 12, color: "var(--red)", fontFamily: "var(--mono)" }}>{genError}</div>}
      {open && (
        <div className="module-card-body">
          <pre style={{ fontFamily: "var(--mono)", fontSize: 11.5, lineHeight: 1.75, padding: "16px 20px", whiteSpace: "pre-wrap", wordBreak: "break-word", maxHeight: 420, overflowY: "auto", color: "var(--gray-800)", margin: 0 }}>{prompt}</pre>
          <div style={{ padding: "10px 18px", borderTop: "1px solid var(--gray-200)", display: "flex", justifyContent: "flex-end", gap: 8 }}>
            <button className="btn btn-ghost btn-sm" disabled={isEnhancing} onClick={onEnhance}>
              {isEnhancing ? <Spinner size={12} /> : <IconSparkle size={13} />}
              {enhanced ? "Re-enhance" : "AI enhance"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function GammaTab() {
  const ref = useRef(null);
  const [parsed, setParsed] = useState(null);
  const [fname, setFname] = useState("");
  const [err, setErr] = useState("");
  const [enhanced, setEnhanced] = useState({});
  const [enhancing, setEnhancing] = useState(null);
  const [enhErr, setEnhErr] = useState("");
  const [audience, setAud] = useState("Corporate sustainability teams, supply-chain managers, and training participants (American English)");
  const [tone, setTone] = useState("Clear, informative, professional (American English)");
  const [inclVis, setIV] = useState(true);
  const [introC, setIC] = useState(false);
  const [sumC, setSC] = useState(true);
  const [showSet, setShowSet] = useState(false);
  const [gammaKey, setGammaKey] = useState(() => { try { return localStorage.getItem("t2go_gamma_key") || ""; } catch { return ""; } });
  const [showKey, setShowKey] = useState(false);
  const [generating, setGenerating] = useState({});
  const [genLinks, setGenLinks] = useState({});
  const [genErrors, setGenErrors] = useState({});
  const [genAll, setGenAll] = useState(false);

  const settings = { audience, tone, inclVis, introC, sumC };
  const saveKey = k => { setGammaKey(k); try { localStorage.setItem("t2go_gamma_key", k); } catch {} };

  const load = f => {
    setErr(""); setParsed(null); setEnhanced({});
    const r = new FileReader();
    r.onload = () => {
      const p = parseSOP(r.result);
      if (!p?.length) { setErr("No [Module N: …] blocks found. Export your SOP from Google Docs via File → Download → Markdown."); return; }
      setParsed(p[0]); setFname(f.name);
    };
    r.readAsText(f);
  };

  const handleEnhance = async (mod) => {
    setEnhancing(mod.number); setEnhErr("");
    try { const s = await aiEnhance(mod, parsed.course_title); setEnhanced(p => ({ ...p, [mod.number]: s })); }
    catch (e) { setEnhErr(`M${mod.number}: ${e.message}`); }
    setEnhancing(null);
  };

  const handleGenerate = async (mod) => {
    setGenerating(p => ({ ...p, [mod.number]: "pending" })); setGenErrors(p => ({ ...p, [mod.number]: "" }));
    try {
      const url = await generateInGamma(mod, parsed.course_title, settings, gammaKey, enhanced);
      setGenLinks(p => ({ ...p, [mod.number]: url })); setGenerating(p => ({ ...p, [mod.number]: "done" }));
    } catch (e) { setGenErrors(p => ({ ...p, [mod.number]: e.message })); setGenerating(p => ({ ...p, [mod.number]: "error" })); }
  };

  const handleGenerateAll = async () => {
    setGenAll(true);
    for (const mod of (parsed?.modules || [])) await handleGenerate(mod);
    setGenAll(false);
  };

  const allPrompts = parsed ? parsed.modules.map(m => {
    const em = enhanced[m.number] ? { ...m, slides: (m.slides || []).map((s, i) => enhanced[m.number][i] ? { ...s, bullets: enhanced[m.number][i].enhanced_bullets, visual: enhanced[m.number][i].visual || s.visual } : s) } : m;
    return `MODULE ${m.number}: ${m.title.toUpperCase()}\n\n${buildPrompt(em, parsed.course_title, settings)}`;
  }).join("\n\n\n") : "";

  return (
    <div className="page" style={{ display: "flex", flexDirection: "column", gap: 20 }}>

      {/* Gamma API key — always visible */}
      <div className="card" style={{ borderTop: "3px solid #7C3AED" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 10 }}>
          <span className="card-label" style={{ marginBottom: 0 }}>Gamma API</span>
          {gammaKey && <span className="chip chip-green" style={{ fontSize: 10.5 }}>⚡ Connected</span>}
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <input type="password" className="input input-mono" value={gammaKey} onChange={e => saveKey(e.target.value)} placeholder="sk-gamma-xxxxxxxxxxxxxxxxxxxxxxxx" style={{ flex: 1 }} />
          {gammaKey && <button className="btn btn-ghost btn-sm" onClick={() => saveKey("")}>Clear</button>}
        </div>
        <div style={{ fontSize: 12, color: "var(--gray-500)", marginTop: 8, lineHeight: 1.6 }}>
          <strong>gamma.app → Settings → API key</strong> · Pro, Ultra, Team or Business required · Saved to browser
        </div>
        {gammaKey && parsed && (
          <button className="btn btn-purple btn-sm" style={{ marginTop: 12 }} disabled={genAll} onClick={handleGenerateAll}>
            {genAll ? <Spinner size={13} /> : "⚡"} Generate all {parsed.modules.length} modules in Gamma
          </button>
        )}
      </div>

      {/* SOP drop zone */}
      <div className={`dropzone ${parsed ? "done" : ""}`}
        onClick={() => ref.current?.click()}
        onDragOver={e => e.preventDefault()}
        onDrop={e => { e.preventDefault(); e.dataTransfer.files[0] && load(e.dataTransfer.files[0]); }}>
        <input ref={ref} type="file" accept=".md,.txt,.markdown" style={{ display: "none" }} onChange={e => e.target.files[0] && load(e.target.files[0])} />
        <IconFile size={24} className="dropzone-icon" />
        <div className="dropzone-label">{fname || "Drop your SOP markdown here"}</div>
        <div className="dropzone-sub">{parsed ? `${parsed.modules.length} modules loaded · click to replace` : "Google Docs → File → Download → Markdown (.md)"}</div>
      </div>
      {err && <div style={{ fontSize: 12.5, color: "var(--red)", fontFamily: "var(--mono)" }}>{err}</div>}

      {parsed && (
        <>
          {/* Header */}
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 10 }}>
            <div>
              <h2 style={{ fontSize: 18, fontWeight: 800, letterSpacing: "-0.02em", color: "var(--gray-900)" }}>{parsed.course_title}</h2>
              <div style={{ fontFamily: "var(--mono)", fontSize: 11, color: "var(--gray-400)", marginTop: 3 }}>
                {parsed.modules.length} modules · {parsed.modules.reduce((a, m) => a + (m.slides || []).length, 0)} slides
              </div>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button className="btn btn-outline btn-sm" onClick={() => setShowKey(!showKey)}>
                <IconSettings size={13} /> {showKey ? "Hide" : "Settings"}
              </button>
              <CopyBtn text={allPrompts} label="Copy all" />
            </div>
          </div>

          {/* Settings panel */}
          {showKey && (
            <div className="card card-black animate-slide" style={{ display: "grid", gap: 14 }}>
              <div className="card-label">Gamma settings (pre-filled in every prompt)</div>
              <div style={{ display: "grid", gap: 10 }}>
                <label style={{ fontSize: 11.5, fontWeight: 600, color: "var(--gray-600)" }}>
                  Audience
                  <textarea className="input" value={audience} onChange={e => setAud(e.target.value)} rows={2} style={{ marginTop: 4, resize: "vertical", fontFamily: "var(--font)" }} />
                </label>
                <label style={{ fontSize: 11.5, fontWeight: 600, color: "var(--gray-600)" }}>
                  Tone
                  <input className="input" value={tone} onChange={e => setTone(e.target.value)} style={{ marginTop: 4 }} />
                </label>
              </div>
              <div style={{ display: "flex", gap: 20, flexWrap: "wrap" }}>
                {[[inclVis, setIV, "Visual directions"], [introC, setIC, "Intro card per module"], [sumC, setSC, "Key takeaways card"]].map(([v, s, l]) => (
                  <label key={l} style={{ display: "flex", alignItems: "center", gap: 7, fontSize: 13, fontWeight: 500, cursor: "pointer" }}>
                    <input type="checkbox" checked={v} onChange={e => s(e.target.checked)} style={{ accentColor: "var(--red)" }} /> {l}
                  </label>
                ))}
              </div>
            </div>
          )}

          {/* Module cards */}
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {parsed.modules.map(mod => (
              <ModuleCard key={mod.number} mod={mod} courseTitle={parsed.course_title} settings={settings}
                enhanced={enhanced[mod.number]} onEnhance={() => handleEnhance(mod)} isEnhancing={enhancing === mod.number}
                gammaKey={gammaKey} generating={generating[mod.number]} genLink={genLinks[mod.number]} genError={genErrors[mod.number]}
                onGenerate={() => handleGenerate(mod)} />
            ))}
          </div>
          {enhErr && <div style={{ fontSize: 12, color: "var(--red)", fontFamily: "var(--mono)" }}>{enhErr}</div>}

          {/* How to use */}
          <div className="card card-black">
            <div className="card-label">How to use in Gamma</div>
            {[["Open Gamma", "New presentation → AI → Paste text"], ["Card-by-card mode", "Toggle at top of the content field — required for this format"], ["Paste your prompt", "Copy prompt per module, or Copy all for the full course at once"], ["Left panel", "Text: Detailed · audience & tone are already in the prompt header"], ["Generate", "~30 seconds per deck · edit in Gamma as normal after"]].map(([s, d], i) => (
              <div key={i} style={{ display: "flex", gap: 12, padding: "9px 0", borderBottom: i < 4 ? "1px solid var(--gray-100)" : "none" }}>
                <span className="chip chip-red" style={{ fontSize: 10, flexShrink: 0, alignSelf: "flex-start", marginTop: 2 }}>{i + 1}</span>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13.5 }}>{s}</div>
                  <div style={{ fontSize: 12.5, color: "var(--gray-500)", marginTop: 2 }}>{d}</div>
                </div>
              </div>
            ))}
          </div>

          <button className="btn btn-ghost btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => { setParsed(null); setFname(""); setEnhanced({}); }}>
            <IconRefresh size={13} /> Reset
          </button>
        </>
      )}
    </div>
  );
}
