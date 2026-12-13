import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import "./ClientSchedules.css";
import { deliverableProject, deliverableSections } from "../services/clientDeliverables";
import { api } from "../services/apiClient";

interface Dates { name: string; start: string | null; deadline: string | null }
interface Section extends Dates { tasks?: (Dates & { id: string })[] }
interface ProjectSchedule { id: string; name: string; client_name: string; client_id: string; sections: Section[] }

const DAY = 86400000;
const colors = ["#087a90", "#4869af", "#00846c", "#98621c", "#8054a2"];
const dayNumber = (value: string) => Date.parse(value) / DAY;

function timeAxis(sections: Section[]) {
  const days = sections.flatMap(section => [section, ...(section.tasks ?? [])])
    .flatMap(row => [row.start, row.deadline]).filter((date): date is string => !!date).map(dayNumber);
  const today = Math.floor(Date.now() / DAY);
  const first = days.reduce((min, day) => Math.min(min, day), days[0] ?? today);
  const last = days.reduce((max, day) => Math.max(max, day), first);
  const start = first - ((new Date(first * DAY).getUTCDay() + 6) % 7);
  const weeks = Math.max(4, Math.ceil((last - start + 1) / 7));
  const step = Math.ceil(weeks / 8) * 7;
  const ticks = Array.from({length: Math.ceil(weeks * 7 / step)}, (_, i) => start + i * step);
  return { start, span: ticks.length * step, ticks };
}

type Axis = ReturnType<typeof timeAxis>;

function Timeline({ dates, axis, color }: { dates: Dates; axis: Axis; color: string }) {
  const begin = dates.start || dates.deadline;
  const finish = dates.deadline || dates.start;
  const left = begin ? (dayNumber(begin) - axis.start) / axis.span * 100 : 0;
  const width = begin && finish ? (dayNumber(finish) - dayNumber(begin) + 1) / axis.span * 100 : 0;
  return <td className="schedule-track" style={{backgroundSize: `${100 / axis.ticks.length}% 100%`}}>
    {begin && finish && width > 0 && <span aria-hidden="true" title={`${dates.name} · ${begin} – ${finish}`}
      className={dates.start && dates.deadline ? "schedule-bar" : "schedule-point"}
      style={{left: `${left}%`, width: dates.start && dates.deadline ? `${width}%` : undefined, backgroundColor: color}} />}
  </td>;
}

function duration(row: Dates) {
  if (!row.start || !row.deadline) return null;
  return dayNumber(row.deadline) - dayNumber(row.start) + 1;
}

function ScheduleRow({ projectId, clientId, section, axis, color, onSave }: {
  projectId: string; clientId: string; section: Section; axis: Axis; color: string; onSave: (dates: Dates) => void;
}) {
  const saved = section;
  const [expanded, setExpanded] = useState(false);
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
      await api.put(`/clients/schedules/${await deliverableProject(projectId, clientId)}`, draft);
      onSave(draft);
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
  return <><tr>
    <th scope="row" className="schedule-name" style={{borderLeftColor: color}}>
      {section.tasks?.length ? <button className="schedule-toggle" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {expanded ? "▾" : "▸"} {section.name}</button> : section.name}</th><td>{dateCell("start")}</td>
    <td>{days !== null && days > 0 ? `${days} ${days === 1 ? "day" : "days"}` : "—"}</td>
    <td>{dateCell("deadline")}</td>
    <td>{draft ? <>
      <button className="btn-link" disabled={busy || (days !== null && days < 1)} onClick={save}>Save</button>
      <button className="btn-link" disabled={busy} onClick={() => { setDraft(null); setError(""); }}>Cancel</button>
      {days !== null && days < 1 && <span role="alert">Deadline precedes start.</span>}
    </> : <button className="btn-link" onClick={() => setDraft({name: saved.name, start: saved.start, deadline: saved.deadline})}>Edit dates</button>}
    {error && <span role="alert">{error}</span>}</td>
    <Timeline dates={saved} axis={axis} color={color} />
  </tr>
  {expanded && section.tasks?.map((task, index) => {
    const days = duration(task);
    return <tr key={task.id + index} className="schedule-task"><th scope="row">{task.name}</th>
      <td>{task.start || "—"}</td><td>{days && days > 0 ? `${days} ${days === 1 ? "day" : "days"}` : "—"}</td>
      <td>{task.deadline || "—"}</td><td></td><Timeline dates={task} axis={axis} color={color} /></tr>;
  })}</>;
}

export function ClientSchedules({ clientId }: { clientId: string }) {
  const { hash } = useLocation();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (hash === "#schedule") heading.current?.focus();
  }, [hash, clientId]);
  const [projects, setProjects] = useState<ProjectSchedule[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    const query = "?client_id=" + encodeURIComponent(clientId);
    api.get<ProjectSchedule[]>("/clients/schedules/portfolio" + query)
      .then(data => { if (active) setProjects(data.length ? data : [{ id: "", name: "", client_id: clientId, client_name: "",
        sections: deliverableSections.map(name => ({ name, start: null, deadline: null })) }]); })
      .catch(err => { if (active) setError(err.message || "Could not load schedules."); });
    return () => { active = false; };
  }, [clientId]);
  return <section>
    <h2 id="schedule" ref={heading} tabIndex={-1} style={{ scrollMarginTop: "5rem" }}>Deliverables schedule</h2>
    {error ? <p role="alert">{error}</p> : !projects ? <p>Loading schedules…</p> :
      projects.map(project => {
        const axis = timeAxis(project.sections);
        return <section className="card" key={project.id}>
          {project.name && <h3>{project.name}</h3>}
          <div className="schedule-scroll" role="region" aria-label={`${project.name} Gantt schedule`} tabIndex={0}>
            <table className="schedule-grid"><thead><tr><th>Deliverable section</th><th>Planned start</th>
              <th>Calendar days</th><th>Deadline</th><th>Actions</th>
              <th className="schedule-axis"><div>{axis.ticks.map(day => <span key={day}>{new Date(day * DAY).toLocaleDateString(undefined,
                {month: "short", day: "numeric", year: "2-digit", timeZone: "UTC"})}</span>)}</div></th>
            </tr></thead><tbody>{project.sections.map((section, i) =>
              <ScheduleRow key={section.name} section={section} clientId={clientId} projectId={project.id} axis={axis} color={colors[i % colors.length]}
                onSave={dates => setProjects(current => current?.map(p => p.id !== project.id ? p :
                  {...p, sections: p.sections.map(s => s.name === dates.name ? {...s, ...dates} : s)}) ?? null)} />
            )}</tbody></table>
          </div>
        </section>;
      })}
  </section>;
}
