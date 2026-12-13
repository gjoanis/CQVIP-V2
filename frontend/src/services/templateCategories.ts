export const groups = [
  { slug: "planning", title: "Planning", templates: [
    ["Master Validation Plan (MVP)", "master-validation-plan.docx"],
    ["CQV Execution Schedule", "cqv-execution-schedule.xlsx"],
  ] },
  { slug: "equipment-validation", title: "Equipment validation", templates: [
    ["User Requirements Specification (URS)", "equipment-urs.docx"],
    ["Commissioning Protocol", "equipment-commissioning.docx"],
    ["Installation Qualification (IQ)", "equipment-iq.docx"],
    ["Operational Qualification (OQ)", "equipment-oq.docx"],
    ["Performance Qualification (PQ)", "equipment-pq.docx"],
    ["Installation and Operational Qualification (IOQ)", "equipment-ioq.docx"],
  ] },
  { slug: "risk-analysis-and-traceability", title: "Risk analysis and traceability", templates: [
    ["Process FMEA (pFMEA)", "process-pfmea.xlsx", "/fmea"],
    ["Traceability Matrix", "traceability-matrix.xlsx", "/traceability"],
  ] },
  { slug: "sops-and-work-instructions", title: "SOPs & Work Instructions", templates: [
    ["Standard Operating Procedure (SOP)", "standard-operating-procedure.docx"],
    ["Work Instruction (WI)", "work-instruction.docx"],
  ] },
  { slug: "cleaning-validation", title: "Cleaning Validation", templates: [
    ["Cleaning Validation Plan", "cleaning-validation-plan.docx"],
    ["Cleaning Validation Protocol", "cleaning-validation-protocol.docx"],
    ["Cleaning Validation Summary Report", "cleaning-validation-report.docx"],
  ] },
  { slug: "process-validation", title: "Process Validation", templates: [
    ["Process Validation Plan", "process-validation-plan.docx"],
    ["Process Performance Qualification (PPQ) Protocol", "process-validation-protocol.docx"],
    ["Process Validation Summary Report", "process-validation-report.docx"],
  ] },
];
