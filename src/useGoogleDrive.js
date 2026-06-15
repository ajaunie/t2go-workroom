import { useState, useCallback } from "react";

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";
const API_KEY   = import.meta.env.VITE_GOOGLE_API_KEY   || "";
const SCOPES    = "https://www.googleapis.com/auth/drive.readonly";
const GDOC_MIME = "application/vnd.google-apps.document";

let tokenClient = null, accessToken = null, gapiReady = false;

function loadGapi() {
  return new Promise(resolve => {
    if (gapiReady) { resolve(); return; }
    const poll = setInterval(() => { if (window.gapi) { clearInterval(poll); window.gapi.load("client:picker", () => { window.gapi.client.init({ apiKey: API_KEY }).then(() => { gapiReady = true; resolve(); }); }); } }, 100);
  });
}

function initTokenClient(cb) {
  if (!window.google?.accounts?.oauth2) return;
  tokenClient = window.google.accounts.oauth2.initTokenClient({ client_id: CLIENT_ID, scope: SCOPES, callback: cb });
}

export async function exportDocAsMarkdown(fileId, token) {
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}/export?mimeType=text%2Fplain`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`Drive export failed: ${r.status}`);
  return r.text();
}

export async function downloadFile(fileId, token) {
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`Drive download failed: ${r.status}`);
  return r.text();
}

async function searchDrive(token, query = "") {
  const q = query
    ? `(mimeType='${GDOC_MIME}' or mimeType='text/markdown') and name contains '${query.replace(/'/g, "\\'")}' and trashed=false`
    : `(mimeType='${GDOC_MIME}' or mimeType='text/markdown') and trashed=false`;
  const r = await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&orderBy=modifiedTime desc&pageSize=30&fields=files(id,name,mimeType,modifiedTime)`, { headers: { Authorization: `Bearer ${token}` } });
  if (!r.ok) throw new Error(`Drive search failed: ${r.status}`);
  return (await r.json()).files || [];
}

export function useGoogleDrive() {
  const [authed, setAuthed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [files, setFiles] = useState([]);
  const [searching, setSearching] = useState(false);
  const configured = !!(CLIENT_ID && API_KEY);

  const signIn = useCallback(async () => {
    if (!configured) { setError("Add Google credentials to .env — see .env.example"); return; }
    setLoading(true); setError("");
    try {
      await loadGapi();
      await new Promise((resolve, reject) => {
        initTokenClient(async resp => {
          if (resp.error) { reject(new Error(resp.error)); return; }
          accessToken = resp.access_token; setAuthed(true);
          const recent = await searchDrive(accessToken, "SOP");
          setFiles(recent); resolve();
        });
        tokenClient.requestAccessToken({ prompt: "consent" });
      });
    } catch (e) { setError(e.message); }
    setLoading(false);
  }, [configured]);

  const signOut = useCallback(() => {
    if (accessToken && window.google?.accounts?.oauth2) window.google.accounts.oauth2.revoke(accessToken);
    accessToken = null; setAuthed(false); setFiles([]);
  }, []);

  const search = useCallback(async query => {
    if (!accessToken) return; setSearching(true);
    try { setFiles(await searchDrive(accessToken, query)); } catch (e) { setError(e.message); }
    setSearching(false);
  }, []);

  const openFile = useCallback(async file => {
    if (!accessToken) return null;
    return file.mimeType === GDOC_MIME ? exportDocAsMarkdown(file.id, accessToken) : downloadFile(file.id, accessToken);
  }, []);

  const openPicker = useCallback(async onText => {
    if (!configured) { setError("Add credentials to .env"); return; }
    setLoading(true);
    try {
      await loadGapi();
      const getToken = () => new Promise((resolve, reject) => { initTokenClient(async resp => { if (resp.error) { reject(new Error(resp.error)); return; } accessToken = resp.access_token; setAuthed(true); resolve(resp.access_token); }); tokenClient.requestAccessToken({ prompt: accessToken ? "" : "consent" }); });
      const token = accessToken || await getToken();
      const picker = new window.google.picker.PickerBuilder()
        .addView(new window.google.picker.DocsView().setMimeTypes(`${GDOC_MIME},text/markdown`).setMode(window.google.picker.DocsViewMode.LIST))
        .setOAuthToken(token).setDeveloperKey(API_KEY).setTitle("Select your SOP document")
        .setCallback(async data => { if (data.action !== window.google.picker.Action.PICKED) return; const doc = data.docs[0]; try { const text = doc.mimeType === GDOC_MIME ? await exportDocAsMarkdown(doc.id, token) : await downloadFile(doc.id, token); onText(text, doc.name); } catch (e) { setError(e.message); } })
        .build();
      picker.setVisible(true);
    } catch (e) { setError(e.message); }
    setLoading(false);
  }, [configured]);

  return { authed, loading, error, files, searching, configured, signIn, signOut, search, openFile, openPicker };
}
