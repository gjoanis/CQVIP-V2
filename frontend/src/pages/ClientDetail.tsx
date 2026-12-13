import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { SectionUpload, SectionDownload } from "../components/SectionFiles";
import { ClientSchedules } from "../components/ClientSchedules";
import { DataTable } from "../components/DataTable";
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
    </div>
  );
}
