import { MyTemplates } from "../components/MyTemplates";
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
];

export function DocumentTemplates() {
  return (
    <div>
      <div className="page-header"><h1>Document Templates</h1></div>
      <MyTemplates />
      <p>Select an editable copy and replace the blue prompts with your project details.</p>
      {groups.map(({ title, templates }) => (
        <section key={title}>
          <h2>{title}</h2>
          <ul>
            {templates.map(([label, file]) => (
              <li key={file}><a href={`/validation-templates/${file}`} download>
                {label} ({file.endsWith(".xlsx") ? "Excel" : "Word"})
              </a></li>
            ))}
          </ul>
        </section>
      ))}
      <section>
        <h2>Risk analysis and traceability</h2>
        <ul>
          {[
            ["Process FMEA (pFMEA)", "process-pfmea.xlsx", "/fmea"],
            ["Traceability Matrix", "traceability-matrix.xlsx", "/traceability"],
          ].map(([label, file, path]) => (
            <li key={file}>
              <a href={`/validation-templates/${file}`} download>{label} (Excel)</a>
              {" · "}<Link to={path} aria-label={`Open ${label} in CQVIP`}>Open in CQVIP</Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
