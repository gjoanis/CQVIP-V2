import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { SectionUpload, SectionDownload } from "../components/SectionFiles";
import { ClientSchedules } from "../components/ClientSchedules";
import { DataTable } from "../components/DataTable";
import { useCurrentProject } from "../hooks/useCurrentProject";
import { projectsApi } from "../services/api";
import { api } from "../services/apiClient";
import type { Client, Project } from "../types";

const sections = [
  "Design Specifications",
  "Room Design Specifications (RDS)",
  "Piping and Instrumentation Diagrams (P&ID)",
  "System Impact Assessment (SIA)",
  "Process FMEA (pFMEA)",
  "Facilities & Utilities",
  "Equipment",
  "Computer System Validation",
  "Process Validation",
  "SOPs & Work Instructions",
  "General",
];

interface Deliverable {
  section?: string;
  has_file?: boolean;
  id: string; name: string; kind: string; status: string; reference: string; activity: string;
}
interface ScheduleEntry {
  id: string; name: string; kind: string; status: string;
  start: string | null; planned: string | null; finish: string | null; actual: string | null;
}
interface Overview {
  client: Client;
  projects: (Project & {
    actual_end_date: string | null;
    deliverables: Deliverable[];
    schedule: ScheduleEntry[];
  })[];
}

function FirstProject({ client, onCreated }: { client: Client; onCreated: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const { refreshProjects } = useCurrentProject();
  return <section className="card">
    <h2 id="schedule">Deliverables schedule</h2>
    <p>Create a project for {client.name} to start its schedule.</p>
    <form className="form-inline" onSubmit={async event => {
      event.preventDefault();
      if (busy) return;
      const data = new FormData(event.currentTarget);
      setBusy(true);
      setError("");
      try {
        await projectsApi.create({ client_id: client.id, name: String(data.get("name")).trim(), code: String(data.get("code")).trim() });
        onCreated();
        void refreshProjects();
      } catch (err) {
        setError(err instanceof Error ? err.message : "Could not create project.");
        setBusy(false);
      }
    }}>
      <label className="form-row">Project name<input name="name" required pattern=".*\S.*" maxLength={255} /></label>
      <label className="form-row">Project code<input name="code" required pattern=".*\S.*" maxLength={50} /></label>
      <button className="btn" disabled={busy}>{busy ? "Creating…" : "Create project and open schedule"}</button>
    </form>
    {error && <p role="alert">{error}</p>}
  </section>;
}

export function ClientDetail() {
  const { clientId } = useParams();
  const { setCurrentProjectId } = useCurrentProject();
  const [revision, setRevision] = useState(0);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setOverview(null);
    setError("");
    api.get<Overview>(`/clients/${clientId}/overview`).then(data => {
      if (active) setOverview(data);
    }).catch(err => { if (active) setError(err.message || "Unable to load client."); });
    return () => { active = false; };
  }, [clientId, revision]);

  if (error) return <div className="page-error">{error} · <Link to="/clients">Back to clients</Link></div>;
  if (!overview || overview.client.id !== clientId) return <p className="page-loading">Loading client details…</p>;
  const { client, projects } = overview;
  return (
    <div>
      <Link to="/clients">← Clients</Link>
      <div className="page-header"><h1>{client.name}</h1></div>
      <dl>
        <dt>Industry</dt><dd>{client.industry || "—"}</dd>
        <dt>Contact</dt><dd>{[client.contact_name, client.contact_email].filter(Boolean).join(" · ") || "—"}</dd>
        <dt>Address</dt><dd>{client.address || "—"}</dd>
        <dt>Notes</dt><dd style={{ whiteSpace: "pre-wrap" }}>{client.notes || "—"}</dd>
      </dl>
      {projects.length ? <ClientSchedules key={client.id} clientId={client.id} /> :
        <FirstProject key={client.id} client={client} onCreated={() => setRevision(value => value + 1)} />}
      {projects.length > 0 && <h2>Projects ({projects.length})</h2>}
      {projects.map(p => (
        <section key={p.id} className="card">
          <h3><Link to={`/projects/${p.id}/dashboard`} onClick={() => setCurrentProjectId(p.id)}>{p.name}</Link></h3>
          <p>{p.code} · {p.status.replaceAll("_", " ")}</p>
          {p.description && <p>{p.description}</p>}
          <p>Start: {p.start_date || "—"} · Target finish: {p.target_end_date || "—"} · Actual finish: {p.actual_end_date || "—"}</p>
          <h4>Deliverables</h4>
          {sections.map(section => {
            const rows = p.deliverables.filter(item => (item.section || "General") === section);
            return (
              <section key={section}>
                <h5>{section} ({rows.length})</h5>
                <SectionUpload projectId={p.id} section={section} onSaved={doc => {
                  const deliverable = { id: doc.id, name: doc.name, kind: "Document", status: doc.status,
                    section, has_file: true, reference: `${doc.doc_type} · v${doc.version}`, activity: "" };
                  setOverview(current => current && ({
                    ...current, projects: current.projects.map(project => project.id === p.id
                      ? { ...project, deliverables: [...project.deliverables, deliverable].sort((a, b) => a.name.localeCompare(b.name)) }
                      : project),
                  }));
                }} />
                <DataTable rows={rows} rowKey={r => r.kind + r.id} emptyMessage="No deliverables recorded in this section." columns={[
                  { header: "Deliverable", render: r => r.has_file ? <SectionDownload id={r.id} name={r.name} /> : r.name, sortValue: r => r.name },
                  { header: "Type", render: r => r.kind },
                  { header: "Status", render: r => r.status.replaceAll("_", " ") },
                  { header: "Reference", render: r => r.reference || "—" },
                  { header: "Related activity", render: r => r.activity || "—" },
                ]} />
              </section>
            );
          })}
          <h4>Activities and milestones</h4>
          <DataTable rows={p.schedule} rowKey={r => r.kind + r.id} emptyMessage="No schedule entries recorded." columns={[
            { header: "Activity or milestone", render: r => r.name, sortValue: r => r.name },
            { header: "Type", render: r => r.kind },
            { header: "Start", render: r => r.start || "—" },
            { header: "Planned / due", render: r => r.planned || "—", sortValue: r => r.planned || "9999" },
            { header: "Finish", render: r => r.finish || "—" },
            { header: "Actual / completed", render: r => r.actual || "—" },
            { header: "Status", render: r => r.status.replaceAll("_", " ") },
          ]} />
        </section>
      ))}
    </div>
  );
}
