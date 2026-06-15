// engine.js — SOP parser + Moodle backup surgery

export const cl = t =>
  String(t || "").replace(/\\([\[\]\\!*_#])/g, "$1").replace(/\*\*/g, "").replace(/\*/g, "").replace(/\s+/g, " ").trim();

const NON = new Set(["sop template", "sop: sgtc", "ai guidelines", "review notes"]);

function parseDotted(body) {
  const out = [], pos = [...body.matchAll(/Question\s+(\d+)\.(\d+)/g)];
  for (let i = 0; i < pos.length; i++) {
    const m = pos[i]; let end = i + 1 < pos.length ? pos[i + 1].index : body.length;
    const hc = body.indexOf("###", m.index + 1); if (hc > -1 && hc < end) end = hc;
    const blob = body.slice(m.index + m[0].length, end);
    const ans = blob.match(/\**Correct Answer\s*[:\-]\s*\**\s*([A-D])/i);
    const fo = blob.search(/(?:^|\s)A\)\s/);
    let stem = cl(fo > -1 ? blob.slice(0, fo) : blob.slice(0, 300));
    stem = stem.replace(/(Type|Difficulty|Bloom.s Level|Learning Outcome|Estimated Time)\s*:[^|]*\|?/g, "").replace(/Rationale:.*$/, "").trim();
    const opts = {};
    for (const ch of blob.slice(fo > -1 ? fo : 0).split(/(?:^|\n|\s)(?=[A-D]\)\s)/)) {
      const mm = ch.match(/^\s*([A-D])\)\s*([\s\S]+)/);
      if (mm) opts[mm[1]] = cl(mm[2]).replace(/Correct Answer[\s\S]*$/i, "").replace(/Rationale:[\s\S]*$/, "").trim();
    }
    if (ans && Object.keys(opts).length >= 2) out.push({ module: +m[1], question: stem, options: opts, answer: ans[1].toUpperCase() });
  }
  return out;
}

function parseStarred(body) {
  const out = []; let mod = null, stem = null, opts = {}, correct = null;
  const flush = () => { if (stem && Object.keys(opts).length >= 2 && correct) out.push({ module: mod, question: cl(stem), options: { ...opts }, answer: correct }); stem = null; opts = {}; correct = null; };
  for (const ln of body.split("\n")) {
    const mh = ln.match(/^#{2,4}\s*\**\s*Module\s+(\d+)/i); if (mh) { flush(); mod = +mh[1]; continue; }
    const qm = ln.match(/^\s*\d+\.\s+(.*\?)\s*$/); if (qm) { flush(); stem = qm[1]; continue; }
    if (/^\s*[-*]\s+/.test(ln) && stem) { const ic = ln.includes("**") || ln.includes("\\*\\*"), st = ln.replace(/^\s*[-*]\s+/, "").replace(/[\\*]/g, "").trim(), om = st.match(/^([A-D])\)\s*(.+?)\s*$/); if (om) { opts[om[1]] = cl(om[2]); if (ic) correct = om[1]; } }
  }
  flush(); return out;
}

function parseCourse(title, body) {
  const mods = [...body.matchAll(/\\\[Module\s+(\d+)\s*:\s*(.+?)\\\]/gi)], modules = [];
  for (let i = 0; i < mods.length; i++) {
    const chunk = body.slice(mods[i].index + mods[i][0].length, i + 1 < mods.length ? mods[i + 1].index : body.length);
    const links = [...chunk.slice(0, 900).matchAll(/\[([^\]]+)\]\((https?:\/\/[^\)]+)\)/g)];
    const vlink = links.find(l => !l[2].includes("gamma.app")), gm = chunk.match(/https?:\/\/gamma\.app\/[^\s\)"\\]+/);
    const slideBlocks = chunk.split(/^Slide:\s*/m).slice(1);
    const slides = slideBlocks.map(sb => {
      const lines = sb.split("\n"), ti = cl(lines[0]), ci = lines.findIndex(l => /^Content:/i.test(l)), vi = lines.findIndex(l => /^Visual Direction:/i.test(l));
      const bullets = lines.slice(ci + 1, vi > -1 ? vi : undefined).filter(l => l.trim().match(/^[\*\-]/)).map(l => cl(l.replace(/^[\*\-]\s*/, "")));
      return { title: ti, bullets, visual: vi > -1 ? cl(lines.slice(vi).join(" ").replace(/^Visual Direction:\s*/i, "")) : "" };
    });
    modules.push({ number: +mods[i][1], title: cl(mods[i][2]), video_title: vlink ? cl(vlink[1]) : "", video_link: vlink ? vlink[2] : "", gamma: gm ? gm[0] : "", slides });
  }
  const seen = {};
  for (const m of modules) { if (!(m.number in seen)) seen[m.number] = m; else { if (!seen[m.number].video_link && m.video_link) seen[m.number] = { ...m, gamma: seen[m.number].gamma || m.gamma }; else if (!seen[m.number].gamma && m.gamma) seen[m.number].gamma = m.gamma; } }
  let questions = parseDotted(body); if (!questions.length) questions = parseStarred(body);
  return { course_title: title, modules: Object.keys(seen).map(Number).sort((a, b) => a - b).map(k => seen[k]), questions };
}

export function parseSOP(text) {
  const heads = [...text.matchAll(/^#\s+(.+?)\s*\**\s*$/gm)];
  let out = [];
  const chunks = [];
  for (let i = 0; i < heads.length; i++) {
    const title = cl(heads[i][1]); if (NON.has(title.toLowerCase())) continue;
    chunks.push([title, text.slice(heads[i].index + heads[i][0].length, i + 1 < heads.length ? heads[i + 1].index : text.length)]);
  }
  out = chunks.map(([t, b]) => parseCourse(t, b)).filter(c => c.modules.length);
  if (!out.length) { const tm = text.match(/lecture outline on\s*["""'']+([^"""'']+)["""'']+/i); const s = parseCourse(tm ? cl(tm[1]).replace(/[.\s]+$/, "") : "Untitled Course", text); if (s.modules.length) out = [s]; }
  return out;
}

// Moodle .mbz surgery
export async function gunzip(buf) { const ds = new DecompressionStream("gzip"); const stream = new Blob([buf]).stream().pipeThrough(ds); return new Uint8Array(await new Response(stream).arrayBuffer()); }
export async function gzipBytes(buf) { const cs = new CompressionStream("gzip"); const stream = new Blob([buf]).stream().pipeThrough(cs); return new Uint8Array(await new Response(stream).arrayBuffer()); }

export function parseTar(bytes) {
  const td = new TextDecoder(); const files = []; let off = 0, pendingLongName = null;
  while (off + 512 <= bytes.length) {
    const block = bytes.subarray(off, off + 512); if (block.every(b => b === 0)) break;
    let name = td.decode(block.subarray(0, 100)).replace(/\0[\s\S]*$/, ""); const prefix = td.decode(block.subarray(345, 500)).replace(/\0[\s\S]*$/, ""); if (prefix) name = prefix + "/" + name;
    const size = parseInt(td.decode(block.subarray(124, 136)).replace(/\0[\s\S]*$/, "").trim() || "0", 8); const type = String.fromCharCode(block[156]); off += 512; const data = bytes.slice(off, off + size); off += Math.ceil(size / 512) * 512;
    if (type === "L") { pendingLongName = td.decode(data).replace(/\0[\s\S]*$/, ""); continue; } if (pendingLongName) { name = pendingLongName; pendingLongName = null; }
    if (type === "0" || type === "\0" || type === "") files.push({ name, data });
  }
  return files;
}

export function buildTar(files) {
  const enc = new TextEncoder(); const chunks = [];
  for (const f of files) {
    const header = new Uint8Array(512); const put = (s, o, l) => header.set(enc.encode(s).subarray(0, l), o);
    let name = f.name, prefix = ""; if (name.length > 100) { const cut = name.lastIndexOf("/", name.length - 101 + 154); prefix = name.slice(0, cut); name = name.slice(cut + 1); }
    put(name, 0, 100); put("0000644\0", 100, 8); put("0000000\0", 108, 8); put("0000000\0", 116, 8); put(f.data.length.toString(8).padStart(11, "0") + "\0", 124, 12); put(Math.floor(Date.now() / 1000).toString(8).padStart(11, "0") + "\0", 136, 12); put("        ", 148, 8); header[156] = 48; put("ustar\0", 257, 6); put("00", 263, 2); if (prefix) put(prefix, 345, 155);
    let sum = 0; for (let i = 0; i < 512; i++) sum += header[i]; put(sum.toString(8).padStart(6, "0") + "\0 ", 148, 8);
    chunks.push(header, f.data, new Uint8Array((512 - (f.data.length % 512)) % 512));
  }
  chunks.push(new Uint8Array(1024)); const total = chunks.reduce((a, c) => a + c.length, 0); const out = new Uint8Array(total); let o = 0; for (const c of chunks) { out.set(c, o); o += c.length; } return out;
}

const escXml = s => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const youtubeId = url => { for (const p of [/[?&]v=([\w-]{6,})/, /youtu\.be\/([\w-]{6,})/, /\/embed\/([\w-]{6,})/, /\/shorts\/([\w-]{6,})/]) { const m = (url || "").match(p); if (m) return m[1]; } return null; };

function questionPageXml(pid, prev, nxt, idx, total, q, nextId) {
  const now = String(Math.floor(Date.now() / 1000));
  const answers = Object.keys(q.options).sort().map(letter => {
    const correct = letter === q.answer;
    return `          <answer id="${nextId()}"><jumpto>${correct ? -1 : 0}</jumpto><grade>0</grade><score>${correct ? 1 : 0}</score><flags>0</flags><timecreated>${now}</timecreated><timemodified>0</timemodified><answer_text>${escXml(`<p>${escXml(q.options[letter])}</p>`)}</answer_text><response>${escXml(correct ? "<p>Correct</p>" : "<p>Incorrect</p>")}</response><answerformat>1</answerformat><responseformat>1</responseformat><attempts></attempts></answer>`;
  });
  return `      <page id="${pid}"><prevpageid>${prev}</prevpageid><nextpageid>${nxt}</nextpageid><qtype>3</qtype><qoption>0</qoption><layout>0</layout><display>0</display><timecreated>${now}</timecreated><timemodified>0</timemodified><title>Knowledge Check: ${idx} of ${total}</title><contents>${escXml(`<p>${escXml(q.question)}</p>`)}</contents><contentsformat>1</contentsformat><answers>${answers.join("")}</answers><branches></branches></page>`;
}

function rewriteLesson(xml, mod, courseTitle, questions, gammaSrc) {
  const warns = [];
  const n = mod.number;
  xml = xml.replace(/(<lesson id="\d+">[\s\S]*?<name>)[\s\S]*?(<\/name>)/, (_, a, b) => a + escXml(mod.title) + b);
  const pagesM = xml.match(/<pages>([\s\S]*)<\/pages>/);
  if (!pagesM) return { xml, warns: [`M${n}: no <pages> block`] };
  const raw = [...pagesM[1].matchAll(/<page id="(\d+)">([\s\S]*?)<\/page>/g)];
  const allIds = [], contentPages = [];
  for (const m of raw) { allIds.push(+m[1]); for (const a of m[2].matchAll(/<answer id="(\d+)"/g)) allIds.push(+a[1]); if (m[2].match(/<qtype>(\d+)<\/qtype>/)[1] === "20") contentPages.push([m[1], m[2]]); }
  if (!contentPages.length) return { xml, warns: [`M${n}: no content pages`] };
  const newTitle = `Module ${n}: ${mod.title}`;
  contentPages[0][1] = contentPages[0][1].replace(/<title>[\s\S]*?<\/title>/, () => `<title>${escXml(newTitle)}</title>`);
  if (gammaSrc) { const embed = `<p><iframe style="width: 1400px; max-width: 100%; height: 650px;" title="${escXml(newTitle)}" src="${gammaSrc.trim()}" allow="fullscreen"></iframe></p>`; contentPages[0][1] = contentPages[0][1].replace(/<contents>[\s\S]*?<\/contents>/, () => `<contents>${escXml(embed)}</contents>`); } else warns.push(`M${n}: no Gamma embed`);
  if (contentPages.length > 1) {
    let body2 = contentPages[1][1];
    if (mod.video_link) {
      const newHref = escXml(mod.video_link), newText = escXml(`Click Here for a Video on ${mod.video_title || mod.title}`);
      let sw = false; body2 = body2.replace(/(&lt;a\s[^&]*href=")[^"]*("[^&]*&gt;)[\s\S]*?(&lt;\/a&gt;)/, (_, pre, post, close) => { sw = true; return `&lt;a href="${newHref}"&gt;${newText}${close}`; });
      if (!sw) warns.push(`M${n}: no <a> tag on video page`);
      body2 = body2.replace(/<title>[\s\S]*?<\/title>/, () => `<title>${escXml(courseTitle)}</title>`);
      const thumbUrl = youtubeId(mod.video_link) ? `https://img.youtube.com/vi/${youtubeId(mod.video_link)}/maxresdefault.jpg` : null;
      if (thumbUrl) { const img = escXml(`<img class="img-fluid" style="display:block;margin:auto;" src="${thumbUrl}" width="624" height="351" alt="${escXml(mod.video_title || mod.title)}">`); let is = false; body2 = body2.replace(/&lt;img\b[\s\S]*?&gt;/, () => { is = true; return img; }); if (!is) body2 = body2.replace(/<contents>/, m0 => m0 + "&lt;p&gt;" + img + "&lt;/p&gt;"); }
    } else warns.push(`M${n}: no video link`);
    contentPages[1][1] = body2;
  }
  const modQs = questions.filter(q => q.module === n); if (!modQs.length) warns.push(`M${n}: no questions`);
  let idCounter = Math.max(...allIds) + 1; const nextId = () => idCounter++;
  const qIds = modQs.map(() => nextId()); const chain = [...contentPages.map(p => +p[0]), ...qIds];
  const rendered = [];
  contentPages.forEach(([pid, body], i) => { const prev = i > 0 ? chain[i - 1] : 0, nxt = i + 1 < chain.length ? chain[i + 1] : 0; body = body.replace(/<prevpageid>-?\d+<\/prevpageid>/, `<prevpageid>${prev}</prevpageid>`).replace(/<nextpageid>-?\d+<\/nextpageid>/, `<nextpageid>${nxt}</nextpageid>`); rendered.push(`      <page id="${pid}">${body}</page>`); });
  modQs.forEach((q, j) => { const pos = contentPages.length + j; rendered.push(questionPageXml(qIds[j], chain[pos - 1], pos + 1 < chain.length ? chain[pos + 1] : 0, j + 1, modQs.length, q, nextId)); });
  xml = xml.slice(0, pagesM.index) + "<pages>\n" + rendered.join("\n") + "\n    </pages>" + xml.slice(pagesM.index + pagesM[0].length);
  return { xml, warns };
}

function deleteLesson(workdir, mb, directory, moduleid) {
  mb = mb.replace(new RegExp(`<activity>\\s*<moduleid>${moduleid}</moduleid>[\\s\\S]*?</activity>\\s*`, ""), "").replace(new RegExp(`<setting>\\s*<level>activity</level>\\s*<activity>lesson_${moduleid}</activity>[\\s\\S]*?</setting>\\s*`, "g"), "");
  return mb;
}

export async function buildCourse(mbzBytes, course, gammaFills, shortname, log) {
  const td = new TextDecoder(), te = new TextEncoder();
  log("Unpacking backup…");
  const files = parseTar(await gunzip(mbzBytes));
  const fmap = new Map(files.map((f, i) => [f.name.replace(/^\.\//, ""), i]));
  const getText = name => td.decode(files[fmap.get(name)].data);
  const setText = (name, text) => { files[fmap.get(name)].data = te.encode(text); };
  if (!fmap.has("moodle_backup.xml")) throw new Error("Not a valid Moodle backup");
  let mb = getText("moodle_backup.xml");
  const acts = [...mb.matchAll(/<activity>\s*<moduleid>(\d+)<\/moduleid>\s*<sectionid>(\d+)<\/sectionid>\s*<modulename>(\w+)<\/modulename>\s*<title>([\s\S]*?)<\/title>\s*<directory>([\s\S]*?)<\/directory>/g)];
  const lessons = {}; for (const a of acts) if (a[3] === "lesson") lessons[a[1]] = { title: a[4], dir: a[5].trim() };
  const sectionFiles = files.filter(f => /sections\/section_\d+\/section\.xml$/.test(f.name));
  let order = [], contentSectionName = null;
  for (const sf of sectionFiles) { const s = td.decode(sf.data); const seq = s.match(/<sequence>([^<]*)<\/sequence>/); const ids = seq ? seq[1].split(",").filter(x => lessons[x]) : []; if (ids.length) { order = order.concat(ids); contentSectionName = sf.name.replace(/^\.\//, ""); } }
  const mods = course.modules, all_warnings = [], report = { rewritten: [], deleted: [], warnings: [] };
  if (order.length < mods.length) throw new Error(`Donor has ${order.length} lessons but course needs ${mods.length} modules`);
  for (let i = 0; i < mods.length; i++) {
    const mod = mods[i], mid = order[i], lpath = lessons[mid].dir.replace(/^\.\//, "") + "/lesson.xml";
    const { xml, warns } = rewriteLesson(getText(lpath), mod, course.course_title, course.questions, (gammaFills[mod.number] || "").trim());
    setText(lpath, xml); all_warnings.push(...warns);
    const nq = course.questions.filter(q => q.module === mod.number).length;
    report.rewritten.push(`${lessons[mid].title.trim()} → M${mod.number}: ${mod.title} (${nq} qs)`);
    mb = mb.replace(new RegExp(`(<moduleid>${mid}</moduleid>\\s*<sectionid>\\d+</sectionid>\\s*<modulename>lesson</modulename>\\s*<title>)[\\s\\S]*?(</title>)`), (_, a, b) => a + escXml(mod.title) + b);
    log(`Rewrote lesson ${i + 1}/${mods.length}`);
  }
  const deleteIds = order.slice(mods.length);
  for (const mid of deleteIds) { mb = deleteLesson(null, mb, lessons[mid].dir, mid); report.deleted.push(lessons[mid].title.trim()); }
  for (const sf of sectionFiles) { let s = td.decode(sf.data); s = s.replace(/<sequence>([^<]*)<\/sequence>/, (_, seq) => `<sequence>${seq.split(",").filter(x => x && !deleteIds.includes(x)).join(",")}</sequence>`); sf.data = te.encode(s); }
  const full = "Textiles2Go: " + course.course_title;
  mb = mb.replace(/<original_course_fullname>[\s\S]*?<\/original_course_fullname>/, () => `<original_course_fullname>${escXml(full)}</original_course_fullname>`).replace(/<original_course_shortname>[\s\S]*?<\/original_course_shortname>/, () => `<original_course_shortname>${escXml(shortname)}</original_course_shortname>`);
  setText("moodle_backup.xml", mb);
  if (fmap.has("course/course.xml")) { let cx = getText("course/course.xml"); cx = cx.replace(/<fullname>[\s\S]*?<\/fullname>/, () => `<fullname>${escXml(full)}</fullname>`).replace(/<shortname>[\s\S]*?<\/shortname>/, () => `<shortname>${escXml(shortname)}</shortname>`); setText("course/course.xml", cx); }
  if (contentSectionName) { let s = getText(contentSectionName); s = s.replace(/<name>[\s\S]*?<\/name>/, () => `<name>${escXml(course.course_title)}</name>`); setText(contentSectionName, s); }
  log("Repacking…");
  const kept = files.filter(f => !deleteIds.some(mid => f.name.replace(/^\.\//, "").startsWith(lessons[mid].dir.replace(/^\.\//, "") + "/")));
  const gz = await gzipBytes(buildTar(kept));
  log("Done"); report.warnings = all_warnings; return { bytes: gz, report };
}
