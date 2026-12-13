import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { SectionUpload, SectionDownload } from "../components/SectionFiles";
import { ClientSchedules } from "../components/ClientSchedules";
import { DataTable } from "../components/DataTable";
import { useCurrentProject } from "../hooks/useCurrentProject";
import { api } from "../services/apiClient";
import type { Client, Project } from "../types";

import { deliverableSections } from "../services/clientDeliverables";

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

export function ClientDetail() {
  const { clientId } = useParams();
  const { setCurrentProjectId } = useCurrentProject();
  const [newFiles, setNewFiles] = useState<Deliverable[]>([]);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    setOverview(null);
    setNewFiles([]);
    setError("");
    api.get<Overview>(`/clients/${clientId}/overview`).then(data => {
      if (active) setOverview(data);
    }).catch(err => { if (active) setError(err.message || "Unable to load client."); });
    return () => { active = false; };
  }, [clientId]);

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
      <h2>Deliverables</h2>
      {deliverableSections.map((section, index) => (
        <details key={section} className="card">
          <summary>{index + 1}. {section}</summary>
          {(projects.length ? projects : [{ id: "", name: "", deliverables: newFiles }]).map(p => {
            const rows = p.deliverables.filter(item => item.section === section ||
              (item.section === "Facilities & Utilities" && ["Facilities", "Utilities"].includes(section)));
            return <section key={p.id}>
              {projects.length > 1 && <h4>{p.name}</h4>}
              <SectionUpload projectId={p.id} clientId={client.id} section={section} onSaved={doc => {
                const file = { id: doc.id, name: doc.name, kind: "Document", status: doc.status,
                  section, has_file: true, reference: doc.doc_type, activity: "" };
                if (!p.id) setNewFiles(current => [...current, file]);
                else setOverview(current => current && ({ ...current, projects: current.projects.map(project =>
                  project.id === p.id ? {...project, deliverables: [...project.deliverables, file]} : project) }));
              }} />
                <DataTable rows={rows} rowKey={r => r.kind + r.id} emptyMessage="No deliverables recorded in this section." columns={[
                  { header: "Deliverable", render: r => r.has_file ? <SectionDownload id={r.id} name={r.name} /> : r.name, sortValue: r => r.name },
                  { header: "Type", render: r => r.kind },
                  { header: "Status", render: r => r.status.replaceAll("_", " ") },
                  { header: "Reference", render: r => r.reference || "—" },
                  { header: "Related activity", render: r => r.activity || "—" },
                ]} />
            </section>;
          })}
        </details>
      ))}
      <ClientSchedules key={client.id} clientId={client.id} />
      {projects.map(p => (
        <details key={p.id} className="card">
          <summary>{p.name} · Project information</summary>
          <h3><Link to={`/projects/${p.id}/dashboard`} onClick={() => setCurrentProjectId(p.id)}>{p.name}</Link></h3>
          <p>{p.code} · {p.status.replaceAll("_", " ")}</p>
          {p.description && <p>{p.description}</p>}
          <p>Start: {p.start_date || "—"} · Target finish: {p.target_end_date || "—"} · Actual finish: {p.actual_end_date || "—"}</p>
          {p.deliverables.some(item => !item.section || item.section === "General") && <>
            <h4>Other project records</h4>
            {p.deliverables.filter(item => !item.section || item.section === "General").map(item =>
              <p key={item.kind + item.id}>{item.has_file ? <SectionDownload id={item.id} name={item.name} /> : item.name}</p>)}
          </>}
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
        </details>
      ))}
    </div>
  );
}
