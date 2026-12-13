import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { clientsApi } from "../services/api";
import { api, downloadFile } from "../services/apiClient";
import { deliverableProject, deliverableSections } from "../services/clientDeliverables";
import { groups } from "../services/templateCategories";
import { useCurrentProject } from "../hooks/useCurrentProject";
import type { Client } from "../types";

interface Pending { id: string; filename: string; preview: string; suggestion: string }

function Inbox({ clientId, setLocked }: { clientId: string; setLocked: (locked: boolean) => void }) {
  const { projects, loading: projectsLoading } = useCurrentProject();
  const available = projects.filter(p => p.client_id === clientId);
  const [project, setProject] = useState("");
  const [rows, setRows] = useState<Pending[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [destinations, setDestinations] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  useEffect(() => {
    let active = true;
    api.get<Pending[]>(`/intake/${clientId}`).then(data => { if (active) setRows(data); })
      .catch(err => { if (active) setErrors([err.message]); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [clientId]);

  function lock(value: boolean) { setBusy(value); setLocked(value); }
  async function upload(files: File[]) {
    if (!files.length || busy || loading) return;
    lock(true); setErrors([]);
    let added = 0;
    try {
      for (const [i, file] of files.entries()) {
        setStatus(`Reading ${i + 1} of ${files.length}: ${file.name}`);
        try {
          if (file.size > 32 * 1024 * 1024) throw new Error("Maximum file size is 32 MB.");
          const form = new FormData();
          form.append("file", file);
          const row = await api.upload<Pending>(`/intake/${clientId}`, form);
          setRows(list => [...list, row]);
          added++;
        } catch (err) { setErrors(list => [...list, file.name + " — " + (err instanceof Error ? err.message : "Upload failed")]); }
      }
      setStatus(`${added} of ${files.length} uploaded for review.`);
    } finally { lock(false); }
  }

  const destination = (r: Pending) => destinations[r.id] ?? r.suggestion;
  const chosen = rows.filter(r => selected.includes(r.id));
  const projectId = project || (available.length === 1 ? available[0].id : "");
  const needsProject = chosen.some(r => destination(r).startsWith("deliverable:"));
  const ready = chosen.length > 0 && chosen.every(r => destination(r)) &&
    (!needsProject || (!projectsLoading && (available.length === 0 || !!projectId)));
  async function fileSelected() {
    if (!ready || busy) return;
    lock(true); setErrors([]);
    let filed = 0;
    try {
      const target = needsProject ? await deliverableProject(projectId, clientId) : null;
      for (const row of chosen) {
        try {
          await api.post(`/intake/${clientId}/${row.id}/file`, {destination: destination(row), project_id: target});
          setRows(list => list.filter(r => r.id !== row.id));
          setSelected(ids => ids.filter(id => id !== row.id));
          filed++;
        } catch (err) { setErrors(list => [...list, row.filename + " — " + (err instanceof Error ? err.message : "Filing failed")]); }
      }
      setStatus(`Filed ${filed} of ${chosen.length} selected files.`);
    } catch (err) { setErrors([err instanceof Error ? err.message : "Could not open client workspace."]); }
    finally { lock(false); }
  }
  return <>
    <label className="card form-row" style={{borderStyle: "dashed"}} onDragOver={e => e.preventDefault()}
      onDrop={e => { e.preventDefault(); void upload(Array.from(e.dataTransfer.files)); }}>
      Drop files here or choose files (32 MB per file)
      <input type="file" multiple disabled={busy || loading} onChange={e => {
        const files = Array.from(e.target.files ?? []); e.target.value = ""; void upload(files);
      }} />
    </label>
    <p role="status">{status}</p>
    {errors.map((e,i) => <p key={i} role="alert">{e}</p>)}
    <h2>Pending review ({rows.length})</h2>
    {loading ? <p>Loading inbox…</p> : !rows.length ? <p>No files pending review.</p> : <>
      {available.length > 0 && <label className="form-row">Project for client deliverables
        <select value={projectId} disabled={busy} onChange={e => setProject(e.target.value)}>
          <option value="">Choose a project</option>{available.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select></label>}
      <label><input type="checkbox" disabled={busy} checked={selected.length === rows.length}
        onChange={e => setSelected(e.target.checked ? rows.map(r => r.id) : [])} /> Select all</label>
      {rows.map(r => <section key={r.id} className="card">
        <label><input type="checkbox" disabled={busy} checked={selected.includes(r.id)} onChange={e =>
          setSelected(ids => e.target.checked ? [...ids,r.id] : ids.filter(id => id !== r.id))} /> {r.filename}</label>
        <button className="btn-link" onClick={async () => {
          try { await downloadFile(`/intake/${clientId}/${r.id}/download`, r.filename); }
          catch { setErrors(list => [...list, "Could not download " + r.filename]); }
        }}>Download original</button>
        {r.preview ? <details><summary>Extracted text</summary><p>{r.preview}</p></details> :
          <p>No text extracted. Review the filename and destination.</p>}
        <label className="form-row">Destination<select value={destination(r)} disabled={busy}
          onChange={e => setDestinations(values => ({...values, [r.id]: e.target.value}))}>
          <option value="">Choose a destination</option>
          <optgroup label="Client deliverables">{deliverableSections.map(s => <option key={s} value={"deliverable:"+s}>Client · {s}</option>)}</optgroup>
          <optgroup label="My document templates">{groups.map(g => <option key={g.slug} value={"template:"+g.title}>Template · {g.title}</option>)}</optgroup>
        </select></label>
      </section>)}
      <button className="btn" disabled={busy || !ready} onClick={fileSelected}>File selected ({chosen.length})</button>
    </>}
    <p><Link to={`/clients/${clientId}`}>Client deliverables</Link> · <Link to="/templates">Document Templates</Link></p>
  </>;
}

export function ClientIntake() {
  const [clients, setClients] = useState<Client[]>([]);
  const [clientId, setClientId] = useState("");
  const [locked, setLocked] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { clientsApi.list().then(setClients).catch(err => setError(err.message)); }, []);
  return <div><div className="page-header"><h1>Client File Intake</h1></div>
    <p>Choose a client, upload files, then review their suggested destinations before filing.</p>
    {error && <p role="alert">{error}</p>}
    <label className="form-row">Client<select value={clientId} disabled={locked} onChange={e => setClientId(e.target.value)}>
      <option value="">Choose a client</option>{clients.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
    </select></label>
    {clientId && <Inbox key={clientId} clientId={clientId} setLocked={setLocked} />}
  </div>;
}
