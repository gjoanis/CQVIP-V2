import { useEffect, useState } from "react";
import { api, downloadFile } from "../services/apiClient";
import { MyTemplates, type Template } from "../components/MyTemplates";
import { Link } from "react-router-dom";

const groups = [
  { title: "Planning", templates: [
    ["Master Validation Plan (MVP)", "master-validation-plan.docx"],
    ["CQV Execution Schedule", "cqv-execution-schedule.xlsx"],
  ] },
  { title: "Equipment validation", templates: [
    ["User Requirements Specification (URS)", "equipment-urs.docx"],
    ["Commissioning Protocol", "equipment-commissioning.docx"],
    ["Installation Qualification (IQ)", "equipment-iq.docx"],
    ["Operational Qualification (OQ)", "equipment-oq.docx"],
    ["Performance Qualification (PQ)", "equipment-pq.docx"],
    ["Installation and Operational Qualification (IOQ)", "equipment-ioq.docx"],
  ] },
  { title: "Risk analysis and traceability", templates: [
    ["Process FMEA (pFMEA)", "process-pfmea.xlsx", "/fmea"],
    ["Traceability Matrix", "traceability-matrix.xlsx", "/traceability"],
  ] },
  { title: "SOPs & Work Instructions", templates: [
    ["Standard Operating Procedure (SOP)", "standard-operating-procedure.docx"],
    ["Work Instruction (WI)", "work-instruction.docx"],
  ] },
  { title: "Cleaning Validation", templates: [
    ["Cleaning Validation Plan", "cleaning-validation-plan.docx"],
    ["Cleaning Validation Protocol", "cleaning-validation-protocol.docx"],
    ["Cleaning Validation Summary Report", "cleaning-validation-report.docx"],
  ] },
  { title: "Process Validation", templates: [
    ["Process Validation Plan", "process-validation-plan.docx"],
    ["Process Performance Qualification (PPQ) Protocol", "process-validation-protocol.docx"],
    ["Process Validation Summary Report", "process-validation-report.docx"],
  ] },
];

const locations = groups.map(group => group.title);

export function DocumentTemplates() {
  const [uploads, setUploads] = useState<Template[] | null>(null);
  const [error, setError] = useState("");
  const [moving, setMoving] = useState<string | null>(null);
  useEffect(() => {
    let active = true;
    api.get<Template[]>("/document-templates").then(rows => { if (active) setUploads(rows); })
      .catch(err => { if (active) { setError(err.message); setUploads([]); } });
    return () => { active = false; };
  }, []);

  async function move(id: string, location: string) {
    setMoving(id);
    setError("");
    try {
      const updated = await api.patch<Template>(`/document-templates/${id}`, { location });
      setUploads(rows => (rows ?? []).map(row => row.id === id ? updated : row));
    } catch (err) { setError(err instanceof Error ? err.message : "Could not change location."); }
    finally { setMoving(null); }
  }

  const categories = uploads?.some(row => !row.location)
    ? [...groups, { title: "Uncategorized", templates: [] }] : groups;
  return <div>
    <div className="page-header"><h1>Document Templates</h1></div>
    {uploads !== null ? <MyTemplates locations={locations} onAdded={item => setUploads(rows => [...(rows ?? []), item])} />
      : <p>Loading your templates…</p>}
    {error && <p role="alert">{error}</p>}
    <p>Select an editable copy and replace the blue prompts with your project details.</p>
    {categories.map(({ title, templates }) => <section key={title}>
      <h2>{title}</h2>
      <ul>
        {templates.map(([label, file, path]) => <li key={file}>
          <a href={`/validation-templates/${file}`} download>{label} ({file.endsWith(".xlsx") ? "Excel" : "Word"})</a>
          {path && <> · <Link to={path} aria-label={`Open ${label} in CQVIP`}>Open in CQVIP</Link></>}
        </li>)}
        {uploads?.filter(row => (row.location || "Uncategorized") === title).map(row => <li key={row.id}>
          <button className="btn-link" onClick={async () => {
            try { await downloadFile(`/document-templates/${row.id}/download`, row.filename); }
            catch { setError("Could not download the template."); }
          }}>{row.title}</button>
          <select aria-label={`Location for ${row.title}`} value={row.location ?? ""} disabled={moving !== null}
            onChange={event => move(row.id, event.target.value)}>
            {!row.location && <option value="" disabled>Select a location</option>}
            {locations.map(name => <option key={name}>{name}</option>)}
          </select>
        </li>)}
      </ul>
    </section>)}
  </div>;
}
