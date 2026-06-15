import { useState, useRef, useCallback } from "react";
import { IconFile, IconPackage, IconCheck, IconSettings, IconRefresh, IconDownload, Spinner } from "../Icons.jsx";
import { parseSOP, buildCourse } from "../engine.js";

function DropBox({ label, sub, accept, onFile, name, done, icon: Icon }) {
  const ref = useRef(null);
  const [drag, setDrag] = useState(false);
  return (
    <div className={`dropzone ${done ? "done" : ""} ${drag ? "drag" : ""}`}
      onClick={() => ref.current?.click()}
      onDragOver={e => { e.preventDefault(); setDrag(true); }}
      onDragLeave={() => setDrag(false)}
      onDrop={e => { e.preventDefault(); setDrag(false); e.dataTransfer.files[0] && onFile(e.dataTransfer.files[0]); }}>
      <input ref={ref} type="file" accept={accept} style={{ display: "none" }} onChange={e => e.target.files[0] && onFile(e.target.files[0])} />
      <Icon size={24} className="dropzone-icon" />
      <div className="dropzone-label">{name || label}</div>
      <div className="dropzone-sub">{name ? "click to replace" : sub}</div>
    </div>
  );
}

export default function MoodleTab() {
  const [courses, setCourses] = useState([]);
  const [sopName, setSopName] = useState("");
  const [mbzBytes, setMbzBytes] = useState(null);
  const [mbzName, setMbzName] = useState("");
  const [selected, setSelected] = useState(null);
  const [gamma, setGamma] = useState({});
  const [courseTitle, setCT] = useState("");
  const [shortname, setShort] = useState("");
  const [useThumbs, setUT] = useState(true);
  const [express, setExpress] = useState(true);
  const [showTune, setShowTune] = useState(false);
  const [parseErr, setParseErr] = useState("");
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState("");
  const [result, setResult] = useState(null);
  const [buildErr, setBuildErr] = useState("");

  const course = selected !== null ? courses[selected] : null;

  const pick = useCallback((i, list) => {
    const cs = list || courses; setSelected(i); setResult(null); setBuildErr("");
    setCT(cs[i].course_title);
    setShort(cs[i].course_title.split(" ").filter(Boolean).map(w => w[0]).join("").toUpperCase().slice(0, 10));
    const g = {}; for (const m of cs[i].modules) if (m.gamma) g[m.number] = m.gamma; setGamma(g);
  }, [courses]);

  const loadSop = f => {
    setParseErr(""); setCourses([]); setSelected(null); setResult(null);
    const r = new FileReader();
    r.onload = () => {
      try { const p = parseSOP(r.result); if (!p.length) { setParseErr("No [Module N: …] blocks found."); return; } setSopName(f.name); setCourses(p); if (p.length === 1) pick(0, p); }
      catch (e) { setParseErr(e.message); }
    };
    r.readAsText(f);
  };

  const loadMbz = f => {
    setResult(null); setBuildErr("");
    const r = new FileReader(); r.onload = () => { setMbzBytes(new Uint8Array(r.result)); setMbzName(f.name); }; r.readAsArrayBuffer(f);
  };

  const build = async () => {
    if (typeof DecompressionStream === "undefined") { setBuildErr("Browser doesn't support in-page decompression — use Chrome, Edge, or Firefox."); return; }
    setBusy(true); setBuildErr(""); setResult(null); setLog("Starting…");
    try {
      const eff = { ...course, course_title: (courseTitle || course.course_title).trim() };
      const { bytes, report } = await buildCourse(mbzBytes, eff, gamma, shortname || eff.course_title.slice(0, 32), m => setLog(m));
      const url = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" }));
      const fname = eff.course_title.replace(/[^\w\- ]/g, "").trim().replace(/ /g, "_") + ".mbz";
      setResult({ url, fname, report, size: bytes.length });
    } catch (e) { setBuildErr(e.message); }
    setBusy(false);
  };

  const gc = course ? course.modules.filter(m => gamma[m.number]).length : 0;

  return (
    <div className="page" style={{ display: "flex", flexDirection: "column", gap: 20 }}>

      {/* Express toggle */}
      <label style={{ display: "flex", alignItems: "center", gap: 9, fontSize: 13, fontWeight: 600, cursor: "pointer", color: express ? "var(--red)" : "var(--gray-500)" }}>
        <input type="checkbox" checked={express} onChange={e => setExpress(e.target.checked)} style={{ accentColor: "var(--red)", width: 15, height: 15 }} />
        ⚡ Express — build automatically when both files are ready
      </label>

      {/* Drop zones */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 14 }}>
        <DropBox label="SOP Markdown" sub="Google Docs → Download → Markdown" accept=".md,.txt,.markdown" onFile={loadSop} name={sopName} done={!!courses.length} icon={IconFile} />
        <DropBox label="Donor backup" sub="Any existing T2Go course (.mbz)" accept=".mbz,.gz" onFile={loadMbz} name={mbzName} done={!!mbzBytes} icon={IconPackage} />
      </div>
      {parseErr && <div style={{ fontSize: 12.5, color: "var(--red)", fontFamily: "var(--mono)" }}>{parseErr}</div>}

      {/* Course picker */}
      {courses.length > 1 && (
        <div className="card card-black">
          <div className="card-label">Multiple courses found — pick one</div>
          {courses.map((c, i) => (
            <button key={i} onClick={() => pick(i)} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", width: "100%", textAlign: "left", padding: "11px 14px", marginBottom: 6, borderRadius: 7, cursor: "pointer", border: `1.5px solid ${selected === i ? "var(--red)" : "var(--gray-200)"}`, background: selected === i ? "#FFF5F5" : "var(--white)", fontFamily: "var(--font)" }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{c.course_title}</div>
                <div style={{ fontFamily: "var(--mono)", fontSize: 11, color: "var(--gray-400)", marginTop: 2 }}>{c.modules.length} modules · {c.questions.length} questions</div>
              </div>
              {selected === i && <IconCheck size={16} color="var(--red)" />}
            </button>
          ))}
        </div>
      )}

      {/* Course summary */}
      {course && (
        <div className="card card-red">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", flexWrap: "wrap", gap: 8, marginBottom: 16 }}>
            <h2 style={{ fontSize: 17, fontWeight: 800, letterSpacing: "-0.01em" }}>{courseTitle || course.course_title}</h2>
            <div style={{ fontFamily: "var(--mono)", fontSize: 11, color: "var(--gray-400)" }}>
              {course.modules.length} mods · {course.questions.length} qs · {gc}/{course.modules.length} gamma {gc === course.modules.length ? "✓" : ""}
            </div>
          </div>
          {course.modules.map(m => {
            const nq = course.questions.filter(q => q.module === m.number).length;
            return (
              <div key={m.number} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: 13, padding: "8px 0", borderBottom: "1px solid var(--gray-100)" }}>
                <span className="module-num" style={{ fontSize: 10 }}>M{m.number}</span>
                <span style={{ fontWeight: 600, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.title}</span>
                <span className={`chip chip-sm chip-mono ${m.video_link ? "chip-green" : "chip-red"}`} style={{ fontSize: 10, padding: "2px 7px" }}>{m.video_link ? "video ✓" : "no video"}</span>
                <span className={`chip chip-sm chip-mono ${gamma[m.number] ? "chip-blue" : "chip-amber"}`} style={{ fontSize: 10, padding: "2px 7px" }}>{gamma[m.number] ? "gamma ✓" : "no gamma"}</span>
                <span className="chip chip-gray chip-mono" style={{ fontSize: 10, padding: "2px 7px" }}>{nq} qs</span>
              </div>
            );
          })}

          <div style={{ display: "flex", gap: 10, marginTop: 16, flexWrap: "wrap" }}>
            <button className="btn btn-outline btn-sm" onClick={() => setShowTune(!showTune)}>
              <IconSettings size={13} /> {showTune ? "Hide" : "Fine-tune"}
            </button>
            {!express && (
              <button className="btn btn-red" disabled={busy || !mbzBytes} onClick={build} style={{ opacity: busy || !mbzBytes ? 0.5 : 1 }}>
                {busy ? <Spinner size={14} /> : <IconPackage size={14} />}
                {busy ? "Building…" : !mbzBytes ? "Drop donor backup first" : "Build .mbz"}
              </button>
            )}
            {express && mbzBytes && !busy && !result && (
              <button className="btn btn-red" onClick={build}>
                <IconPackage size={14} /> Build now
              </button>
            )}
          </div>

          {showTune && (
            <div style={{ marginTop: 16, display: "grid", gap: 12, borderTop: "1px solid var(--gray-200)", paddingTop: 16 }}>
              <div style={{ display: "grid", gridTemplateColumns: "2fr 1fr", gap: 12 }}>
                <label style={{ fontSize: 12, fontWeight: 600, color: "var(--gray-600)" }}>Course title<input className="input" value={courseTitle} onChange={e => { setCT(e.target.value); setResult(null); }} style={{ marginTop: 4 }} /></label>
                <label style={{ fontSize: 12, fontWeight: 600, color: "var(--gray-600)" }}>Shortname<input className="input" value={shortname} onChange={e => { setShort(e.target.value); setResult(null); }} style={{ marginTop: 4 }} /></label>
              </div>
              {course.modules.map(m => (
                <label key={m.number} style={{ fontSize: 12, fontWeight: 600, color: "var(--gray-600)" }}>
                  M{m.number} — {m.title} — Gamma embed URL
                  <input className="input input-mono" value={gamma[m.number] || ""} placeholder="https://gamma.app/embed/… (blank = keep donor embed)" onChange={e => { setGamma({ ...gamma, [m.number]: e.target.value }); setResult(null); }} style={{ marginTop: 4 }} />
                </label>
              ))}
              <label style={{ fontSize: 13, fontWeight: 500, display: "flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                <input type="checkbox" checked={useThumbs} onChange={e => { setUT(e.target.checked); setResult(null); }} style={{ accentColor: "var(--red)" }} /> YouTube thumbnails on video pages
              </label>
            </div>
          )}
        </div>
      )}

      {/* Building indicator */}
      {busy && (
        <div className="card" style={{ borderTop: "3px solid var(--red)", display: "flex", alignItems: "center", gap: 14 }}>
          <Spinner size={20} color="var(--red)" />
          <div>
            <div style={{ fontWeight: 700, fontSize: 13, textTransform: "uppercase", letterSpacing: "0.05em" }}>Building backup</div>
            <div style={{ fontFamily: "var(--mono)", fontSize: 11.5, color: "var(--gray-400)", marginTop: 2 }}>{log}</div>
          </div>
        </div>
      )}
      {buildErr && <div style={{ fontSize: 12.5, color: "var(--red)", fontFamily: "var(--mono)", padding: "10px 14px", background: "#FFF5F5", border: "1px solid var(--red)", borderRadius: 6 }}>{buildErr}</div>}

      {/* Result */}
      {result && (
        <div style={{ background: "var(--gray-950)", color: "#fff", borderRadius: 10, padding: "22px 24px", borderTop: "4px solid var(--red)" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 14 }}>
            <div>
              <div style={{ fontFamily: "var(--mono)", fontSize: 10, letterSpacing: "0.12em", textTransform: "uppercase", color: "#FF6B6B", marginBottom: 5 }}>Ready to restore · {(result.size / 1048576).toFixed(1)} MB</div>
              <div style={{ fontWeight: 800, fontSize: 18, letterSpacing: "-0.01em" }}>{result.fname}</div>
            </div>
            <a href={result.url} download={result.fname} className="btn btn-red" style={{ textDecoration: "none" }}>
              <IconDownload size={15} /> Download .mbz
            </a>
          </div>
          <div style={{ marginTop: 16, borderTop: "1px solid #2A2A2A", paddingTop: 14, display: "grid", gap: 5 }}>
            {result.report.rewritten.map((r, i) => <div key={i} style={{ display: "flex", gap: 8, fontSize: 13, color: "#DDD" }}><IconCheck size={13} color="var(--red)" style={{ flexShrink: 0, marginTop: 2 }} /> {r}</div>)}
            {result.report.deleted.length > 0 && <div style={{ fontSize: 12, color: "#666" }}>Removed {result.report.deleted.length} extra donor lesson{result.report.deleted.length > 1 ? "s" : ""}</div>}
            {result.report.warnings.map((w, i) => <div key={i} style={{ fontSize: 12, color: "#FF9980" }}>⚠ {w}</div>)}
          </div>
          <div style={{ marginTop: 12, fontFamily: "var(--mono)", fontSize: 10, color: "#555", letterSpacing: "0.06em", textTransform: "uppercase" }}>
            Moodle → Course administration → Restore → Upload · Test in sandbox first
          </div>
        </div>
      )}

      <button className="btn btn-ghost btn-sm" style={{ alignSelf: "flex-start" }} onClick={() => { setSopName(""); setCourses([]); setSelected(null); setMbzBytes(null); setMbzName(""); setResult(null); setGamma({}); setParseErr(""); setBuildErr(""); setShowTune(false); }}>
        <IconRefresh size={13} /> Start over
      </button>
    </div>
  );
}
