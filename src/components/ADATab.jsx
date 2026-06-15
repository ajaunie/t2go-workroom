import { useState } from "react";
import { IconAlert, IconCheck, IconDown, IconUp, IconCopy, IconDownload, IconRefresh, Spinner } from "../Icons.jsx";

const WCAG=[{id:"img_alt",label:"Images missing alt text",wcag:"1.1.1",level:"A",color:"var(--red)"},{id:"link_text",label:"Non-descriptive link text",wcag:"2.4.4",level:"A",color:"var(--red)"},{id:"form_label",label:"Form inputs missing labels",wcag:"1.3.1",level:"A",color:"var(--red)"},{id:"btn_name",label:"Buttons with no accessible name",wcag:"4.1.2",level:"A",color:"var(--red)"},{id:"heading_order",label:"Heading hierarchy issues",wcag:"1.3.1",level:"A",color:"var(--amber)"},{id:"iframe_title",label:"iframes missing title",wcag:"2.4.1",level:"A",color:"var(--amber)"},{id:"table_header",label:"Tables missing headers",wcag:"1.3.1",level:"A",color:"var(--amber)"},{id:"empty_links",label:"Empty anchor tags",wcag:"2.4.4",level:"A",color:"var(--red)"},{id:"lang_attr",label:"Missing lang on <html>",wcag:"3.1.1",level:"A",color:"var(--red)"},{id:"skip_link",label:"No skip navigation link",wcag:"2.4.1",level:"A",color:"var(--amber)"}];

const ZTE_PAGES=[{label:"ZTE Home",url:"https://textiles.ncsu.edu/zte/"},{label:"ZTE About",url:"https://textiles.ncsu.edu/zte/about"},{label:"ZTE People",url:"https://textiles.ncsu.edu/group/centers-and-institutes/zeis-textiles-extension/"},{label:"Professional Ed",url:"https://textiles.ncsu.edu/zte/professional-education-programs/"},{label:"Textile Fundamentals",url:"https://textiles.ncsu.edu/zte/textilefundamentals/"},{label:"ZTE News",url:"https://textiles.ncsu.edu/news/tag/zeis-textiles-extension"},{label:"T2Go / OASIS",url:"https://textiles.ncsu.edu/oasis/"},{label:"Wilson College",url:"https://textiles.ncsu.edu/"}];

function runChecks(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const issues = [];
  doc.querySelectorAll("img").forEach(img=>{ if(!img.hasAttribute("alt")) issues.push({check:"img_alt",detail:`<img src="${(img.getAttribute("src")||"").slice(0,60)}">`}); });
  const bad=new Set(["click here","here","read more","learn more","more","link","this","click","view"]);
  doc.querySelectorAll("a[href]").forEach(a=>{ const txt=(a.textContent||"").trim().toLowerCase(),aria=(a.getAttribute("aria-label")||"").trim(); if(!txt&&!aria) issues.push({check:"empty_links",detail:`<a href="${(a.getAttribute("href")||"").slice(0,60)}">`}); else if(txt&&bad.has(txt)&&!aria) issues.push({check:"link_text",detail:`"${txt}" — ${(a.getAttribute("href")||"").slice(0,50)}`}); });
  doc.querySelectorAll("input:not([type='hidden']):not([type='submit']):not([type='button']),textarea,select").forEach(el=>{ const id=el.id,aria=el.getAttribute("aria-label")||el.getAttribute("aria-labelledby"); if(!((id&&doc.querySelector(`label[for="${id}"]`))||aria)) issues.push({check:"form_label",detail:`<${el.tagName.toLowerCase()} id="${id||"none"}">`}); });
  doc.querySelectorAll("button,[role='button']").forEach(btn=>{ const txt=(btn.textContent||"").trim(),aria=btn.getAttribute("aria-label")||btn.getAttribute("aria-labelledby")||btn.getAttribute("title"); if(!txt&&!aria) issues.push({check:"btn_name",detail:`<button class="${(btn.className||"").slice(0,40)}">`}); });
  const hTags=[...doc.querySelectorAll("h1,h2,h3,h4,h5,h6")]; let prev=0; hTags.forEach(h=>{ const l=+h.tagName[1]; if(prev&&l>prev+1) issues.push({check:"heading_order",detail:`Jumped H${prev}→H${l}: "${(h.textContent||"").trim().slice(0,50)}"`}); prev=l; });
  doc.querySelectorAll("iframe").forEach(f=>{ if(!f.getAttribute("title")&&!f.getAttribute("aria-label")) issues.push({check:"iframe_title",detail:`<iframe src="${(f.getAttribute("src")||"").slice(0,60)}">`}); });
  doc.querySelectorAll("table").forEach(t=>{ if(!t.querySelector("th")&&!t.querySelector("[scope]")) issues.push({check:"table_header",detail:`Table with ${t.querySelectorAll("tr").length} rows`}); });
  const html2=doc.querySelector("html"); if(!html2||!html2.getAttribute("lang")) issues.push({check:"lang_attr",detail:"<html> has no lang attribute"});
  const firstHrefs=[...doc.querySelectorAll("a")].slice(0,5).map(a=>(a.getAttribute("href")||"").toLowerCase()); if(!firstHrefs.some(h=>h.includes("#main")||h.includes("#content")||h.includes("skip"))) issues.push({check:"skip_link",detail:"No skip-to-main-content link near top"});
  return issues;
}

async function fetchAndCheck(url) {
  for (const p of [`https://corsproxy.io/?url=${encodeURIComponent(url)}`,`https://api.allorigins.win/raw?url=${encodeURIComponent(url)}`]) {
    try { const r=await fetch(p,{signal:AbortSignal.timeout(12000)}); if(!r.ok) continue; const html=await r.text(); if(html.length>500) return runChecks(html); } catch { continue; }
  }
  throw new Error("Could not fetch — blocked by CORS or network");
}

export default function ADATab() {
  const [pages, setPages] = useState(ZTE_PAGES.map(p=>({...p,checked:true})));
  const [customUrl, setCustomUrl] = useState("");
  const [results, setResults] = useState({});
  const [running, setRunning] = useState(false);
  const [expanded, setExpanded] = useState({});
  const [copied, setCopied] = useState(false);

  const toggle = url => setPages(prev=>prev.map(p=>p.url===url?{...p,checked:!p.checked}:p));
  const addCustom = () => { if(!customUrl.trim()||!customUrl.startsWith("http")) return; setPages(prev=>[...prev,{label:customUrl.replace(/https?:\/\//,"").slice(0,40),url:customUrl.trim(),checked:true}]); setCustomUrl(""); };

  const runAudit = async () => {
    const toCheck=pages.filter(p=>p.checked); if(!toCheck.length) return;
    setRunning(true); setResults({});
    for (const page of toCheck) {
      setResults(prev=>({...prev,[page.url]:{loading:true,issues:[],error:null}}));
      try { const issues=await fetchAndCheck(page.url); setResults(prev=>({...prev,[page.url]:{loading:false,issues,error:null}})); }
      catch(e) { setResults(prev=>({...prev,[page.url]:{loading:false,issues:[],error:e.message}})); }
    }
    setRunning(false);
  };

  const buildReport = () => {
    const lines=["# ZTE ADA / WCAG 2.1 Accessibility Report",`Date: ${new Date().toLocaleDateString()}`,""];
    for (const page of pages.filter(p=>results[p.url])) {
      const r=results[page.url]; lines.push(`## ${page.label}`,page.url,"");
      if(r.error){lines.push(`❌ ${r.error}`,"");continue;}
      if(!r.issues.length){lines.push("✓ No issues found","");continue;}
      const grouped={}; r.issues.forEach(i=>{if(!grouped[i.check])grouped[i.check]=[];grouped[i.check].push(i.detail);});
      for(const[check,details]of Object.entries(grouped)){const meta=WCAG.find(c=>c.id===check);lines.push(`### ${meta?.label||check} (WCAG ${meta?.wcag} ${meta?.level})`,...details.slice(0,5).map(d=>`- ${d}`),details.length>5?`  ...+${details.length-5} more`:"","");}
    }
    return lines.join("\n");
  };

  const doneCount = pages.filter(p=>results[p.url]&&!results[p.url].loading).length;
  const totalIssues = Object.values(results).reduce((a,r)=>a+(r.issues?.length||0),0);

  return (
    <div className="page" style={{ display:"flex", flexDirection:"column", gap:20 }}>

      {/* Page selector */}
      <div className="card card-red">
        <div className="card-label">Pages to audit</div>
        <div style={{ display:"grid", gap:6, marginBottom:14 }}>
          {pages.map(p=>(
            <label key={p.url} className={`check-row ${p.checked?"checked":""}`} onClick={()=>toggle(p.url)}>
              <div style={{ width:17, height:17, borderRadius:4, border:`1.5px solid ${p.checked?"var(--blue)":"var(--gray-300)"}`, background:p.checked?"var(--blue)":"transparent", display:"flex", alignItems:"center", justifyContent:"center", flexShrink:0, transition:"all .12s" }}>
                {p.checked&&<IconCheck size={11} color="#fff" strokeWidth={3}/>}
              </div>
              <div style={{ flex:1, minWidth:0 }}>
                <div style={{ fontWeight:600, fontSize:13.5 }}>{p.label}</div>
                <div style={{ fontFamily:"var(--mono)", fontSize:10.5, color:"var(--gray-400)", overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>{p.url}</div>
              </div>
              {results[p.url]&&!results[p.url].loading&&(
                results[p.url].error
                  ?<span className="chip chip-amber" style={{ fontSize:10.5 }}>fetch error</span>
                  :<span className={`chip ${results[p.url].issues.length?"chip-red":"chip-green"}`} style={{ fontSize:11, flexShrink:0 }}>
                    {results[p.url].issues.length?`${results[p.url].issues.length} issues`:"✓ pass"}
                  </span>
              )}
              {results[p.url]?.loading&&<Spinner size={13} color="var(--gray-400)"/>}
            </label>
          ))}
        </div>

        <div style={{ display:"flex", gap:8, marginBottom:14 }}>
          <input className="input input-mono" value={customUrl} onChange={e=>setCustomUrl(e.target.value)} onKeyDown={e=>e.key==="Enter"&&addCustom()} placeholder="Add custom URL — https://..." style={{ flex:1 }}/>
          <button className="btn btn-outline btn-sm" onClick={addCustom} disabled={!customUrl.trim()||!customUrl.startsWith("http")}>+ Add</button>
        </div>

        <div style={{ display:"flex", gap:10, flexWrap:"wrap", alignItems:"center" }}>
          <button className="btn btn-red" disabled={running||!pages.filter(p=>p.checked).length} onClick={runAudit} style={{ opacity:running||!pages.filter(p=>p.checked).length?0.5:1 }}>
            {running?<Spinner size={14}/>:<IconAlert size={14}/>} {running?`Auditing ${doneCount}/${pages.filter(p=>p.checked).length}…`:"Run ADA Audit"}
          </button>
          {doneCount>0&&<>
            <button className="btn btn-outline btn-sm" onClick={async()=>{await navigator.clipboard.writeText(buildReport());setCopied(true);setTimeout(()=>setCopied(false),2000);}}><IconCopy size={13}/> {copied?"Copied":"Copy report"}</button>
            <button className="btn btn-red btn-sm" onClick={()=>{const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([buildReport()],{type:"text/plain"}));a.download=`zte-ada-report-${new Date().toISOString().slice(0,10)}.md`;a.click();}}><IconDownload size={13}/> Download</button>
          </>}
        </div>
      </div>

      {/* Stats */}
      {doneCount>0&&<div className="stat-grid">
        {[[doneCount,"Pages audited","var(--blue)"],[pages.filter(p=>results[p.url]&&!results[p.url].error&&results[p.url].issues.length===0).length,"Passing","var(--green)"],[pages.filter(p=>results[p.url]&&results[p.url].issues.length>0).length,"With issues","var(--red)"],[totalIssues,"Total issues","var(--red)"]].map(([n,l,c])=>(
          <div className="stat-card" key={l} style={{ borderTop:`3px solid ${c}` }}>
            <div className="stat-num" style={{ color:c }}>{n}</div>
            <div className="stat-label">{l}</div>
          </div>
        ))}
      </div>}

      {/* Per-page results */}
      {pages.filter(p=>results[p.url]&&!results[p.url].loading).map(page=>{
        const r=results[page.url]; if(r.loading) return null;
        const grouped={}; (r.issues||[]).forEach(i=>{if(!grouped[i.check])grouped[i.check]=[];grouped[i.check].push(i.detail);});
        const isOpen=expanded[page.url];
        const status=r.error?"error":r.issues.length?"issues":"pass";
        const borderColor={"error":"var(--amber)","issues":"var(--red)","pass":"var(--green)"}[status];
        return (
          <div key={page.url} style={{ border:"1px solid var(--gray-200)", borderLeft:`4px solid ${borderColor}`, borderRadius:8, background:"var(--white)", overflow:"hidden" }}>
            <div style={{ display:"flex", alignItems:"center", gap:12, padding:"13px 18px", cursor:"pointer" }} onClick={()=>setExpanded(p=>({...p,[page.url]:!p[page.url]}))}>
              <div style={{ flex:1 }}>
                <div style={{ fontWeight:700, fontSize:14 }}>{page.label}</div>
                <div style={{ fontFamily:"var(--mono)", fontSize:10.5, color:"var(--gray-400)", marginTop:2 }}>{page.url}</div>
              </div>
              {r.error?<span className="chip chip-amber">{r.error.slice(0,50)}</span>:r.issues.length===0?<span className="chip chip-green">✓ No issues</span>:<span className="chip chip-red">{r.issues.length} issue{r.issues.length!==1?"s":""}</span>}
              {isOpen?<IconUp size={15} color="var(--gray-400)"/>:<IconDown size={15} color="var(--gray-400)"/>}
            </div>
            {isOpen&&!r.error&&r.issues.length>0&&(
              <div style={{ borderTop:"1px solid var(--gray-200)", padding:"16px 20px", background:"var(--gray-50)" }}>
                {WCAG.filter(c=>grouped[c.id]).map(c=>(
                  <div key={c.id} style={{ marginBottom:14 }}>
                    <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:6 }}>
                      <span className="chip chip-mono" style={{ fontSize:10, padding:"2px 7px", background:c.color, color:"#fff" }}>{c.wcag} {c.level}</span>
                      <span style={{ fontWeight:700, fontSize:13.5 }}>{c.label}</span>
                      <span style={{ fontFamily:"var(--mono)", fontSize:11, color:"var(--gray-400)", marginLeft:"auto" }}>{grouped[c.id].length}×</span>
                    </div>
                    {grouped[c.id].slice(0,5).map((d,i)=><div key={i} style={{ fontFamily:"var(--mono)", fontSize:11.5, color:"var(--gray-700)", padding:"3px 0 3px 14px", borderLeft:`2px solid ${c.color}`, marginBottom:3, wordBreak:"break-all" }}>{d}</div>)}
                    {grouped[c.id].length>5&&<div style={{ fontFamily:"var(--mono)", fontSize:11, color:"var(--gray-400)", paddingLeft:14 }}>…+{grouped[c.id].length-5} more</div>}
                  </div>
                ))}
              </div>
            )}
            {isOpen&&!r.error&&r.issues.length===0&&<div style={{ borderTop:"1px solid var(--gray-200)", padding:"13px 20px", fontSize:13.5, color:"var(--green)", fontWeight:600 }}>✓ All WCAG 2.1 Level A checks passed</div>}
          </div>
        );
      })}

      {/* Legend */}
      {!doneCount&&<div className="card card-black">
        <div className="card-label">WCAG 2.1 Level A checks</div>
        <div style={{ display:"grid", gap:7 }}>
          {WCAG.map(c=>(
            <div key={c.id} style={{ display:"flex", alignItems:"center", gap:10, fontSize:13 }}>
              <span className="chip chip-mono" style={{ fontSize:10, padding:"2px 6px", background:c.color, color:"#fff", flexShrink:0 }}>{c.wcag}</span>
              {c.label}
            </div>
          ))}
        </div>
        <div style={{ marginTop:14, fontSize:12, color:"var(--gray-400)", lineHeight:1.6 }}>Pages fetched via CORS proxy. Some textiles.ncsu.edu pages may block external fetch — if a page returns an error, check it manually.</div>
      </div>}
    </div>
  );
}
