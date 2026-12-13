import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../services/apiClient";

interface Dates { name: string; start: string | null; deadline: string | null }
interface ProjectSchedule { id: string; name: string; client_name: string; client_id: string; sections: Dates[] }

function ScheduleRow({ projectId, section }: { projectId: string; section: Dates }) {
  const [saved, setSaved] = useState(section);
  const [draft, setDraft] = useState<Dates | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dates = draft ?? saved;
  const days = dates.start && dates.deadline
    ? (Date.parse(dates.deadline) - Date.parse(dates.start)) / 86400000 + 1 : null;
  async function save() {
    if (!draft) return;
    setBusy(true);
    setError("");
    try {
      await api.put(`/clients/schedules/${projectId}`, draft);
      setSaved(draft);
      setDraft(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save dates.");
    } finally {
      setBusy(false);
    }
  }
  function dateCell(key: "start" | "deadline") {
    return draft ? <input type="date" aria-label={`${section.name} ${key}`} disabled={busy}
      value={draft[key] ?? ""} onChange={event => setDraft({ ...draft, [key]: event.target.value || null })} />
      : saved[key] ?? "Not set";
  }
  return <tr>
    <th scope="row">{section.name}</th><td>{dateCell("start")}</td>
    <td>{days !== null && days > 0 ? `${days} ${days === 1 ? "day" : "days"}` : "—"}</td>
    <td>{dateCell("deadline")}</td>
    <td>{draft ? <>
      <button className="btn-link" disabled={busy || (days !== null && days < 1)} onClick={save}>Save</button>
      <button className="btn-link" disabled={busy} onClick={() => { setDraft(null); setError(""); }}>Cancel</button>
      {days !== null && days < 1 && <span role="alert">Deadline precedes start.</span>}
    </> : <button className="btn-link" onClick={() => setDraft(saved)}>Edit dates</button>}
    {error && <span role="alert">{error}</span>}</td>
  </tr>;
}

export function ClientSchedules() {
  const [projects, setProjects] = useState<ProjectSchedule[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    api.get<ProjectSchedule[]>("/clients/schedules/portfolio")
      .then(data => { if (active) setProjects(data); })
      .catch(err => { if (active) setError(err.message || "Could not load schedules."); });
    return () => { active = false; };
  }, []);
  return <section>
    <h2>Deliverables schedule</h2>
    {error ? <p role="alert">{error}</p> : !projects ? <p>Loading schedules…</p> :
      projects.length === 0 ? <p>No client projects to schedule.</p> :
      projects.map(project => <section className="card" key={project.id}>
        <h3><Link to={`/clients/${project.client_id}`}>{project.client_name}</Link> · {project.name}</h3>
        <div className="data-table-scroll"><table className="data-table">
          <thead><tr><th>Deliverable section</th><th>Start date</th><th>Duration (calendar days)</th><th>Deadline</th><th>Actions</th></tr></thead>
          <tbody>{project.sections.map(section => <ScheduleRow key={section.name} section={section} projectId={project.id} />)}</tbody>
        </table></div>
      </section>)}
  </section>;
}
