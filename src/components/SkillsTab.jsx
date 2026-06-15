import { useState, useRef } from "react";
import { IconTrend, IconFile, IconCheck, IconDownload, IconCopy, IconRefresh, IconAlert, IconSearch, Spinner } from "../Icons.jsx";

const SKILL_KEYWORDS = { "LCA & Environmental Assessment": ["lca","life cycle assessment","environmental impact","carbon footprint","cradle to grave","iso 14040","scope 1","scope 2","scope 3","carbon accounting","epd"], "Sustainability Reporting": ["sustainability reporting","esg","gri","tcfd","csrd","materiality","non-financial reporting","disclosure"], "Circular Economy": ["circular economy","closed loop","take-back","reverse logistics","epr","extended producer responsibility","circular design"], "Textile Recycling": ["textile recycling","mechanical recycling","chemical recycling","fiber to fiber","upcycling","post-consumer recycled","textile waste"], "Sustainable Sourcing": ["sustainable sourcing","responsible sourcing","supply chain transparency","ethical sourcing","supplier audit","traceability"], "Certifications & Standards": ["gots","bluesign","oeko-tex","fair trade","higg index","sac","textile exchange","better cotton","organic content standard"], "Fiber & Material Science": ["fiber","natural fiber","synthetic fiber","recycled fiber","organic cotton","regenerative","lyocell","tencel","biomaterial","material science"], "Supply Chain Management": ["supply chain","logistics","sourcing","procurement","vendor management","factory audit","due diligence"], "Data Analysis": ["data analysis","excel","pivot table","python","sql","tableau","power bi","data visualization","kpi","dashboard"], "Project Management": ["project management","pmp","agile","cross-functional","stakeholder management"], "Regulatory Compliance": ["compliance","regulation","eu taxonomy","fashion act","reach","rsl","mrsl","chemical compliance"], "Chemical Management": ["chemical management","rsl","mrsl","zdhc","bluesign","hazardous substances"], "Carbon & Climate": ["carbon neutral","net zero","science based targets","sbti","carbon offset","renewable energy","decarbonization"], "Social Sustainability": ["social sustainability","human rights","labor rights","living wage","dei","worker wellbeing","social audit"], "Merchandising & Planning": ["merchandising","merchandise planning","open to buy","assortment planning","product development","buying"], "Fashion Industry": ["fashion","apparel","garment","clothing","footwear","accessories","fast fashion","luxury","sportswear"], "Textile Manufacturing": ["manufacturing","production","dyeing","finishing","yarn","fabric","quality control","sampling"], "Innovation & R&D": ["innovation","research and development","material innovation","bio-based","alternative material","prototype"], "Communication": ["communication","writing","presentation","stakeholder engagement","content creation"], "Finance & Cost": ["cost","costing","financial modeling","budget","roi","financial analysis","pricing","margin"] };
const RELEVANCE_T = ["textile","apparel","fashion","garment","clothing","fabric","fiber","yarn","knit","woven","footwear","accessories","denim","sportswear","activewear"];
const RELEVANCE_S = ["sustainability","sustainable","esg","circular","environmental","carbon","climate","social","ethical","responsibility","green","eco","recycl","upcycl","lca","life cycle"];
const RELEVANCE_X = ["retail associate","store manager","sales associate","cashier","truck driver","warehouse picker","call center","customer service representative"];
const T2GO_COURSES = [{ id:"excel",title:"Excel for Fashion Merchandising",topics:["Data Analysis","Finance & Cost","Merchandising & Planning"] },{ id:"lca",title:"Life Cycle Assessment",topics:["LCA & Environmental Assessment","Carbon & Climate","Sustainability Reporting"] },{ id:"materials",title:"Sustainable Material Selection",topics:["Fiber & Material Science","Certifications & Standards","Chemical Management","Sustainable Sourcing"] },{ id:"circular",title:"Circular and Sustainable Systems",topics:["Circular Economy","Textile Recycling","Social Sustainability","Regulatory Compliance"] }];

const isRelevant = (title, desc) => { const t = (title+" "+desc).toLowerCase(), tl = title.toLowerCase(); if (RELEVANCE_X.some(e=>tl.includes(e))) return false; return RELEVANCE_T.some(k=>t.includes(k))||RELEVANCE_S.some(k=>t.includes(k)); };
const getCoverage = s => T2GO_COURSES.filter(c=>c.topics.includes(s)).map(c=>c.id);

function extractSkills(jobs) {
  const counts={},jobsBySkill={};
  for (const job of jobs) { const t=(job.title+" "+job.description).toLowerCase(); for (const [cat,kws] of Object.entries(SKILL_KEYWORDS)) { if (kws.some(k=>t.includes(k))) { counts[cat]=(counts[cat]||0)+1; (jobsBySkill[cat]=jobsBySkill[cat]||new Set()).add(job.title); } } }
  return Object.entries(counts).sort((a,b)=>b[1]-a[1]).map(([skill,count])=>({skill,count}));
}

const PRESETS = ["sustainability coordinator textile","circular economy fashion","LCA analyst apparel","ESG manager textile","sustainable sourcing apparel","textile recycling engineer","supply chain sustainability fashion","material innovation textile"];

export default function SkillsTab() {
  const [subtab, setSubtab] = useState("finder");
  // Job Finder
  const [query, setQuery] = useState("");
  const [location, setLocation] = useState("United States");
  const [sources, setSources] = useState(["indeed","linkedin"]);
  const [limit, setLimit] = useState(50);
  const [proxyFile, setProxyFile] = useState("");
  const [proxyList, setProxyList] = useState([]);
  const [running, setRunning] = useState(false);
  const [finderLog, setFinderLog] = useState("");
  const [finderJobs, setFinderJobs] = useState([]);
  const [showAll, setShowAll] = useState(false);
  const proxyRef = useRef(null);
  // Extractor
  const [extractJobs, setExtractJobs] = useState([]);
  const [skills, setSkills] = useState([]);
  const [filtered, setFiltered] = useState(0);
  const [extracting, setExtracting] = useState(false);
  const [extractErr, setExtractErr] = useState("");
  const [copiedR, setCopiedR] = useState(false);
  const csvRef = useRef(null);

  const loadProxy = f => { const r=new FileReader(); r.onload=()=>{const lines=r.result.split("\n").map(l=>l.trim()).filter(l=>l.length>6&&l.includes("."));setProxyList(lines);setProxyFile(f.name);};r.readAsText(f); };
  const loadCSV = f => { const r=new FileReader(); r.onload=()=>{const rows=r.result.split("\n").slice(1).map(row=>{const cols=row.split(",");return{title:cols[0]?.replace(/^"|"$/g,"")||"",description:cols.slice(3).join(" ").replace(/^"|"$/g,"")||""};}).filter(j=>j.title&&j.description.length>30);setExtractJobs(rows);};r.readAsText(f); };

  const runFinder = async () => {
    setRunning(true); setFinderJobs([]); setFinderLog("");
    await new Promise(r=>setTimeout(r,1000));
    setFinderLog(`Query: "${query}" · Location: ${location}\nSources: ${sources.join(", ")} · Max: ${limit}/source\nProxies loaded: ${proxyList.length}\n\n⚠ Scraping engine coming soon — proxy routing requires the Python backend.\n✓ All UI is ready. Swap runFinder() to activate.`);
    setRunning(false);
  };

  const runExtractor = () => {
    if (!extractJobs.length) { setExtractErr("Load jobs first — use Job Finder or upload a CSV."); return; }
    setExtracting(true); setSkills([]); setExtractErr("");
    const relevant = extractJobs.filter(j=>isRelevant(j.title,j.description));
    setFiltered(extractJobs.length-relevant.length);
    if (!relevant.length) { setExtractErr("No jobs passed the textile/sustainability filter."); setExtracting(false); return; }
    setSkills(extractSkills(relevant));
    setExtracting(false);
  };

  const buildReport = () => {
    const gaps = skills.filter(s=>getCoverage(s.skill).length===0);
    return ["# T2Go Skill Intelligence Report",`Date: ${new Date().toLocaleDateString()}  |  ${extractJobs.length} jobs · ${extractJobs.length-filtered} relevant`,"","## Ranked Skills",...skills.map((s,i)=>{const cov=getCoverage(s.skill);return`${i+1}. **${s.skill}** (${s.count} jobs) — ${cov.length?"Covered by: "+cov.join(", "):"⚠ GAP"}`}),"","## Gaps",...gaps.map(s=>`- ${s.skill} (${s.count} jobs)`),"","## T2Go Coverage",...T2GO_COURSES.map(c=>`- ${c.title}: ${c.topics.join(", ")}`)].join("\n");
  };

  const maxCount = skills.length ? Math.max(...skills.map(s=>s.count)) : 1;
  const gaps = skills.filter(s=>getCoverage(s.skill).length===0);

  return (
    <div className="page" style={{ display: "flex", flexDirection: "column", gap: 20 }}>

      {/* Sub-tab toggle */}
      <div style={{ display: "flex", background: "var(--gray-200)", borderRadius: 8, padding: 3, gap: 3, alignSelf: "flex-start" }}>
        {[["finder","1 · Job Finder"],["extractor","2 · Skill Extractor"]].map(([k,l])=>(
          <button key={k} onClick={()=>setSubtab(k)} style={{ padding:"8px 16px", fontSize:12.5, fontWeight:700, borderRadius:6, border:"none", cursor:"pointer", background:subtab===k?"var(--white)":"transparent", color:subtab===k?"var(--gray-900)":"var(--gray-500)", fontFamily:"var(--font)", boxShadow:subtab===k?"0 1px 3px rgba(0,0,0,0.1)":"none", transition:"all .15s" }}>
            {l} {k==="extractor"&&extractJobs.length>0?`(${extractJobs.length})`:""}
          </button>
        ))}
      </div>

      {/* ── JOB FINDER ── */}
      {subtab==="finder"&&<div style={{ display:"flex", flexDirection:"column", gap:16 }}>
        <div className="card card-red">
          <div className="card-label">Search configuration</div>

          <div style={{ display:"grid", gridTemplateColumns:"1fr 1fr", gap:10, marginBottom:14 }}>
            <label style={{ fontSize:12, fontWeight:600, color:"var(--gray-600)" }}>Search query<input className="input" value={query} onChange={e=>setQuery(e.target.value)} placeholder="e.g. sustainability coordinator textile" style={{ marginTop:4 }}/></label>
            <label style={{ fontSize:12, fontWeight:600, color:"var(--gray-600)" }}>Location<input className="input" value={location} onChange={e=>setLocation(e.target.value)} style={{ marginTop:4 }}/></label>
          </div>

          <div style={{ marginBottom:14 }}>
            <div style={{ fontSize:11, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.07em", color:"var(--gray-400)", marginBottom:8 }}>Quick searches</div>
            <div style={{ display:"flex", flexWrap:"wrap", gap:6 }}>
              {PRESETS.map(p=><button key={p} onClick={()=>setQuery(p)} style={{ fontFamily:"var(--mono)", fontSize:11, padding:"5px 10px", background:query===p?"var(--gray-900)":"var(--gray-100)", color:query===p?"#fff":"var(--gray-600)", border:"1px solid var(--gray-200)", borderRadius:5, cursor:"pointer", transition:"all .12s", fontWeight:500 }}>{p}</button>)}
            </div>
          </div>

          <div style={{ display:"flex", gap:12, alignItems:"center", marginBottom:14, flexWrap:"wrap" }}>
            <div style={{ display:"flex", gap:8 }}>
              {[["indeed","Indeed"],["linkedin","LinkedIn"]].map(([k,l])=>(
                <label key={k} style={{ display:"flex", alignItems:"center", gap:7, cursor:"pointer", padding:"8px 14px", border:`1.5px solid ${sources.includes(k)?"var(--blue)":"var(--gray-200)"}`, borderRadius:7, background:sources.includes(k)?"var(--blue-light)":"var(--white)", transition:"all .12s" }}>
                  <input type="checkbox" checked={sources.includes(k)} onChange={e=>setSources(prev=>e.target.checked?[...prev,k]:prev.filter(s=>s!==k))} style={{ accentColor:"var(--blue)", width:14, height:14 }}/><span style={{ fontWeight:700, fontSize:13 }}>{l}</span>
                </label>
              ))}
            </div>
            <div style={{ display:"flex", gap:6 }}>
              {[25,50,100,200].map(n=><button key={n} onClick={()=>setLimit(n)} style={{ padding:"7px 13px", fontSize:12, fontWeight:700, border:`1.5px solid ${limit===n?"var(--gray-900)":"var(--gray-200)"}`, borderRadius:6, background:limit===n?"var(--gray-900)":"var(--white)", color:limit===n?"#fff":"var(--gray-700)", cursor:"pointer", fontFamily:"var(--font)" }}>{n}</button>)}
            </div>
          </div>

          {/* Proxy upload */}
          <div style={{ marginBottom:18 }}>
            <div style={{ fontSize:11, fontWeight:700, textTransform:"uppercase", letterSpacing:"0.07em", color:"var(--gray-400)", marginBottom:8 }}>ProxyScrape proxy list <span style={{ color:"var(--red)" }}>*required to scrape</span></div>
            <div style={{ display:"flex", gap:10, alignItems:"center", flexWrap:"wrap" }}>
              <div onClick={()=>proxyRef.current?.click()} style={{ display:"inline-flex", alignItems:"center", gap:10, padding:"11px 16px", border:`2px dashed ${proxyFile?"var(--green)":"var(--gray-300)"}`, borderRadius:8, cursor:"pointer", background:proxyFile?"var(--green-light)":"var(--white)", transition:"all .15s" }}>
                <input ref={proxyRef} type="file" accept=".txt,.csv" style={{ display:"none" }} onChange={e=>e.target.files[0]&&loadProxy(e.target.files[0])}/>
                {proxyFile?<><IconCheck size={14} color="var(--green)"/><span style={{ fontWeight:700, fontSize:13, color:"var(--green)" }}>{proxyFile}</span><span style={{ fontFamily:"var(--mono)", fontSize:11, color:"var(--green)" }}>· {proxyList.length} proxies</span></>:<><IconFile size={14} color="var(--gray-400)"/><span style={{ fontSize:13, fontWeight:600, color:"var(--gray-500)" }}>Upload proxy list (.txt)</span></>}
              </div>
              {proxyFile&&<button className="btn btn-ghost btn-sm" onClick={()=>{setProxyFile("");setProxyList([]);}}>Clear</button>}
            </div>
            <div style={{ fontFamily:"var(--mono)", fontSize:11, color:"var(--gray-400)", marginTop:6 }}>One proxy per line · ip:port or ip:port:user:pass · residential proxies at proxyscrape.com</div>
          </div>

          <button className="btn btn-red" disabled={running||!query.trim()||!proxyList.length||!sources.length} onClick={runFinder} style={{ opacity:running||!query.trim()||!proxyList.length||!sources.length?0.45:1 }}>
            {running?<Spinner size={14}/>:<IconSearch size={14}/>} {running?"Scraping…":"Run Job Finder"}
          </button>
          {!proxyList.length&&<div style={{ fontSize:12, color:"var(--amber)", marginTop:8, fontFamily:"var(--mono)" }}>⚠ Upload proxies to enable scraping</div>}
        </div>

        {finderLog&&<div className="card" style={{ borderTop:"3px solid var(--gray-900)" }}>
          <div className="card-label">Scraper log</div>
          <div className="code-block">{finderLog.split("\n").map((l,i)=><div key={i} style={{ color:l.startsWith("✓")?"#6BCB77":l.startsWith("⚠")||l.startsWith("✗")?"#FF6B6B":"#E5E5E5" }}>{l||" "}</div>)}</div>
        </div>}

        {finderJobs.length>0&&<>
          <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", flexWrap:"wrap", gap:10 }}>
            <div>
              <h3 style={{ fontSize:16, fontWeight:800 }}>{finderJobs.length} jobs found</h3>
              <div style={{ fontFamily:"var(--mono)", fontSize:11, color:"var(--gray-400)", marginTop:2 }}>{finderJobs.filter(j=>j.relevant).length} passed relevance filter</div>
            </div>
            <div style={{ display:"flex", gap:8 }}>
              <button className="btn btn-red" onClick={()=>{setExtractJobs(finderJobs.filter(j=>showAll||j.relevant));setSubtab("extractor");}}><IconTrend size={14}/> Send to Extractor →</button>
              <button className="btn btn-outline" onClick={()=>{const csv=["title,company,location,description",...finderJobs.map(j=>`"${j.title.replace(/"/g,"'")}","${(j.company||"").replace(/"/g,"'")}","${(j.location||"").replace(/"/g,"'")}","${j.description.replace(/"/g,"'")}"`)].join("\n");const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));a.download="scraped_jobs.csv";a.click();}}><IconDownload size={14}/> Export CSV</button>
            </div>
          </div>
          <label style={{ display:"flex", alignItems:"center", gap:7, fontSize:13, fontWeight:500, cursor:"pointer" }}><input type="checkbox" checked={showAll} onChange={e=>setShowAll(e.target.checked)} style={{ accentColor:"var(--red)" }}/> Show filtered-out jobs</label>
          {finderJobs.filter(j=>showAll||j.relevant).map((job,i)=>(
            <div key={i} style={{ border:`1px solid ${job.relevant?"var(--gray-200)":"#FCD5D5"}`, borderLeft:`4px solid ${job.relevant?"var(--blue)":"#F9A8A8"}`, borderRadius:8, padding:"12px 16px", background:job.relevant?"var(--white)":"#FFF9F9" }}>
              <div style={{ fontWeight:700, fontSize:14 }}>{job.title}</div>
              <div style={{ fontFamily:"var(--mono)", fontSize:11, color:"var(--gray-400)", marginTop:3 }}>{[job.company,job.location,job.source].filter(Boolean).join(" · ")} <span style={{ color:job.relevant?"var(--green)":"var(--red)", fontWeight:700 }}>{job.relevant?"✓ relevant":"✗ filtered"}</span></div>
              <div style={{ fontSize:12.5, color:"var(--gray-500)", marginTop:6, lineHeight:1.5 }}>{job.description.slice(0,200)}…</div>
            </div>
          ))}
        </>}
      </div>}

      {/* ── SKILL EXTRACTOR ── */}
      {subtab==="extractor"&&<div style={{ display:"flex", flexDirection:"column", gap:16 }}>
        <div className="card card-black">
          <div className="card-label">Input</div>
          {extractJobs.length>0
            ?<div style={{ display:"flex", alignItems:"center", gap:10, padding:"10px 14px", background:"var(--green-light)", border:"1px solid #BBF7D0", borderRadius:6 }}>
              <IconCheck size={14} color="var(--green)"/>
              <span style={{ fontSize:13, fontWeight:700, color:"#15803D" }}>{extractJobs.length} jobs loaded</span>
              <button className="btn btn-ghost btn-sm" style={{ marginLeft:"auto" }} onClick={()=>{setExtractJobs([]);setSkills([]);}}>Clear</button>
            </div>
            :<div style={{ fontSize:13, color:"var(--gray-500)", marginBottom:10 }}>
              No jobs loaded. Use the <button onClick={()=>setSubtab("finder")} style={{ background:"none", border:"none", color:"var(--blue)", fontWeight:700, cursor:"pointer", fontFamily:"var(--font)", fontSize:13, padding:0, textDecoration:"underline" }}>Job Finder</button>, or upload a CSV below.
            </div>
          }
          <div style={{ display:"flex", gap:10, flexWrap:"wrap", marginTop:10 }}>
            <div onClick={()=>csvRef.current?.click()} className="btn btn-ghost btn-sm" style={{ cursor:"pointer" }}><IconFile size={13}/> Upload CSV</div>
            <input ref={csvRef} type="file" accept=".csv,.txt" style={{ display:"none" }} onChange={e=>e.target.files[0]&&loadCSV(e.target.files[0])}/>
            <button className="btn btn-red" disabled={extracting||!extractJobs.length} onClick={runExtractor} style={{ opacity:extracting||!extractJobs.length?0.5:1 }}>
              {extracting?<Spinner size={14}/>:<IconTrend size={14}/>} {extracting?"Extracting…":"Run Extractor"}
            </button>
          </div>
          {extractErr&&<div style={{ fontSize:12.5, color:"var(--red)", marginTop:8, fontFamily:"var(--mono)" }}>{extractErr}</div>}
        </div>

        {skills.length>0&&<>
          <div className="stat-grid">
            {[[extractJobs.length,"Jobs analyzed","var(--blue)"],[extractJobs.length-filtered,"Relevant","var(--green)"],[skills.length,"Skill categories","var(--gray-900)"],[gaps.length,"Coverage gaps","var(--red)"]].map(([n,l,c])=>(
              <div className="stat-card" key={l} style={{ borderTop:`3px solid ${c}` }}>
                <div className="stat-num" style={{ color:c }}>{n}</div>
                <div className="stat-label">{l}</div>
              </div>
            ))}
          </div>

          <div className="card card-black">
            <div style={{ display:"flex", justifyContent:"space-between", alignItems:"center", marginBottom:16 }}>
              <h3 style={{ fontSize:15, fontWeight:800 }}>Ranked Skills</h3>
              <div style={{ display:"flex", gap:12, fontSize:11.5, fontFamily:"var(--mono)" }}>
                <span style={{ color:"var(--blue)" }}>■ covered</span>
                <span style={{ color:"var(--red)" }}>■ gap</span>
              </div>
            </div>
            {skills.map(s=>{const cov=getCoverage(s.skill),covered=cov.length>0,pct=Math.round((s.count/maxCount)*100);const names=cov.map(id=>T2GO_COURSES.find(c=>c.id===id)?.title?.split(" ").slice(0,3).join(" ")).filter(Boolean);return(
              <div key={s.skill} style={{ marginBottom:12 }}>
                <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:4 }}>
                  <span style={{ fontWeight:600, fontSize:13.5, flex:1 }}>{s.skill}</span>
                  <span style={{ fontFamily:"var(--mono)", fontSize:11, color:"var(--gray-400)" }}>{s.count} job{s.count!==1?"s":""}</span>
                  <span className={`chip ${covered?"chip-green":"chip-red"}`} style={{ fontSize:10, padding:"2px 7px" }}>{covered?"✓":"gap"}</span>
                </div>
                <div className="skill-bar-track"><div className="skill-bar-fill" style={{ width:`${pct}%`, background:covered?"var(--blue)":"var(--red)" }}/></div>
                {names.length>0&&<div style={{ fontFamily:"var(--mono)", fontSize:10.5, color:"var(--gray-400)", marginTop:3 }}>→ {names.join(", ")}</div>}
              </div>
            );})}
          </div>

          {gaps.length>0&&<div className="card" style={{ borderTop:"3px solid var(--red)" }}>
            <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:12 }}><IconAlert size={15} color="var(--red)"/><h3 style={{ fontSize:15, fontWeight:800 }}>Coverage gaps</h3></div>
            <div style={{ display:"flex", flexWrap:"wrap", gap:7 }}>{gaps.map(s=><span key={s.skill} className="chip chip-red chip-mono">{s.skill} ({s.count})</span>)}</div>
          </div>}

          <div style={{ display:"flex", gap:10, flexWrap:"wrap" }}>
            <button className="btn btn-outline" onClick={async()=>{await navigator.clipboard.writeText(buildReport());setCopiedR(true);setTimeout(()=>setCopiedR(false),2000);}}>
              <IconCopy size={13}/> {copiedR?"Copied":"Copy report"}
            </button>
            <button className="btn btn-red" onClick={()=>{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([buildReport()],{type:"text/plain"}));a.download=`t2go-skill-report-${new Date().toISOString().slice(0,10)}.md`;a.click();}}>
              <IconDownload size={13}/> Download .md
            </button>
            <button className="btn btn-ghost btn-sm" onClick={()=>{setSkills([]);setFiltered(0);setExtractJobs([]);}}><IconRefresh size={12}/> Reset</button>
          </div>
        </>}
      </div>}
    </div>
  );
}
