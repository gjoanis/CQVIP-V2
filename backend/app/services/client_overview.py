from collections import defaultdict
from datetime import date
import re

from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Deadline, Document, FmeaAnalysis, Milestone, ProjectPhase, Protocol, Report, Requirement, System, Traceability, ValidationActivity
from app.models.document import SectionFile
from app.repositories.project_repository import ProjectRepository


FACILITIES_AND_UTILITIES = "Facilities & Utilities"


def canonical_section(section: str | None) -> str | None:
    if section == "Computer System Validation":
        return "Computer System Validation (CSV)"
    return section


SYSTEM_SECTIONS = {
    "facility_system": "Facilities",
    "utility_system": "Utilities",
    "equipment": "Equipment",
    "process": "Process Validation",
    "computerized_system": "Computer System Validation (CSV)",
}
SECTION_TERMS = {
    "Facilities": r"\bfacilit(?:y|ies)\b",
    "Utilities": r"\butilit(?:y|ies)\b",
    "Equipment": r"\bequipment\b",
    "Process Validation": r"\b(?:process validation|process performance qualification|ppq)\b",
    "Computer System Validation (CSV)": r"\b(?:computerized systems?|computer system validation|csv)\b",
}


DOCUMENT_SECTIONS = {
    "SOP": "SOPs & Work Instructions",
    "WORK_INSTRUCTION": "SOPs & Work Instructions",
    "SIA": "System Impact Assessment (SIA)",
    "PFMEA": "Process FMEA (pFMEA)",
    "RDS": "Room Design Specifications (RDS)",
    "P&ID": "Piping and Instrumentation Diagrams (P&ID)",
    "CSV": "Computer System Validation (CSV)",
    "DS": "Design Specifications",
    "HDS": "Design Specifications",
    "SDS": "Design Specifications",
}
DOCUMENT_TERMS = {
    "SOP": r"\b(?:sops?|standard operating procedures?|wis?|work instructions?)\b",
    "SIA": r"\b(?:sias?|system impact assessments?)\b",
    "PFMEA": r"\b(?:p\s*fmeas?|process fmeas?|process failure modes? (?:and |& )?effects? analys(?:is|es))\b",
    "RDS": r"\b(?:rds|room design spec(?:ification)?s?)\b",
    "P&ID": r"\b(?:p\s*&\s*ids?|piping (?:and |& )?instrumentation diagrams?)\b",
    "CSV": r"\b(?:csv|computeri[sz]ed systems? validation|computer systems? validation)\b",
    "DS": r"\b(?:ds|hds|sds|design spec(?:ification)?s?)\b",
}


def deliverable_section(system_types, label, doc_type=""):
    kind = doc_type.strip().upper().replace(" ", "_")
    if kind in {"SOP", "SOPS", "WI", "WORK_INSTRUCTION", "WORK_INSTRUCTIONS", "STANDARD_OPERATING_PROCEDURE"}:
        return DOCUMENT_SECTIONS["SOP"]
    if kind in {"RDS", "P&ID", "CSV", "PFMEA", "SIA"}:
        return DOCUMENT_SECTIONS[kind]
    # Strip the file suffix so a data file ending in .csv is not a validation record.
    label = re.sub(r"\.(?:docx?|xlsx?|pdf|csv|dwg|dxf)$", "", label, flags=re.I)
    label = re.sub(r"[_-]+", " ", label)
    for code, pattern in DOCUMENT_TERMS.items():
        if re.search(pattern, label, re.I):
            return DOCUMENT_SECTIONS[code]
    if kind in DOCUMENT_SECTIONS:
        return DOCUMENT_SECTIONS[kind]

    sections = {SYSTEM_SECTIONS.get(t, "General") for t in system_types}
    if not sections:
        sections = {section for section, term in SECTION_TERMS.items() if re.search(term, label, re.I)}
    return next(iter(sections)) if len(sections) == 1 else "General"


class Deliverable(BaseModel):
    has_file: bool = False
    section: str
    id: str
    name: str
    kind: str
    status: str
    reference: str = ""
    activity: str = ""


class ScheduleEntry(BaseModel):
    id: str
    name: str
    kind: str
    status: str
    start: date | None = None
    planned: date | None = None
    finish: date | None = None
    actual: date | None = None


class ProjectDetail(BaseModel):
    id: str
    name: str
    code: str
    description: str
    status: str
    start_date: date | None
    target_end_date: date | None
    actual_end_date: date | None
    deliverables: list[Deliverable] = Field(default_factory=list)
    schedule: list[ScheduleEntry] = Field(default_factory=list)

    model_config = {"from_attributes": True}


def project_details(db: Session, owner_id: str, client_id: str) -> list[ProjectDetail]:
    projects = ProjectRepository(db).list_for_owner(owner_id, client_id)
    details = {p.id: ProjectDetail.model_validate(p) for p in projects}
    if not details:
        return []
    ids = list(details)

    def records(model):
        return db.scalars(select(model).where(model.project_id.in_(ids)))

    systems = {(s.project_id, s.id): s.system_type for s in records(System)}
    protocol_systems = defaultdict(set)
    links = (
        select(Traceability.project_id, Traceability.protocol_id, Requirement.system_id)
        .join(Requirement, Requirement.id == Traceability.requirement_id)
        .where(Traceability.project_id.in_(ids), Requirement.project_id == Traceability.project_id,
               Traceability.protocol_id.is_not(None), Requirement.system_id.is_not(None))
        .distinct()
    )
    for project_id, protocol_id, system_id in db.execute(links):
        system_type = systems.get((project_id, system_id))
        if system_type:
            protocol_systems[project_id, protocol_id].add(system_type)

    def linked_section(record, label, doc_type=""):
        system_type = systems.get((record.project_id, record.system_id))
        return deliverable_section([system_type] if system_type else [], label, doc_type)

    documents = select(Document, SectionFile.section).outerjoin(Document.section_file).where(Document.project_id.in_(ids))
    for d, assigned_section in db.execute(documents):
        details[d.project_id].deliverables.append(Deliverable(
            section=canonical_section(assigned_section) or linked_section(d, d.name, d.doc_type), has_file=assigned_section is not None, id=d.id, name=d.name, kind="Document", status=d.status, reference=f"{d.doc_type} · v{d.version}"))
    for r in records(Report):
        details[r.project_id].deliverables.append(Deliverable(
            section=deliverable_section([], r.title), id=r.id, name=r.title, kind="Report", status="Generated", reference=r.generated_at.date().isoformat()))
    for f in records(FmeaAnalysis):
        details[f.project_id].deliverables.append(Deliverable(section=DOCUMENT_SECTIONS["PFMEA"], id=f.id, name=f.title, kind="FMEA", status=f.status))
    protocols = select(Protocol, ValidationActivity).join(Protocol.validation_activity).where(ValidationActivity.project_id.in_(ids))
    for p, activity in db.execute(protocols):
        details[activity.project_id].deliverables.append(Deliverable(
            section=deliverable_section(protocol_systems[activity.project_id, p.id], f"{p.title} {activity.name}"),
            id=p.id, name=p.title, kind="Protocol", status=p.status, reference=f"{p.protocol_number} · v{p.version}", activity=activity.name))
    for a in records(ValidationActivity):
        details[a.project_id].schedule.append(ScheduleEntry(
            id=a.id, name=a.name, kind="Validation activity", start=a.start_date, planned=a.planned_date,
            finish=a.end_date, actual=a.actual_date, status=a.status))
    for p in records(ProjectPhase):
        details[p.project_id].schedule.append(ScheduleEntry(
            id=p.id, name=p.name, kind="Project phase", start=p.start_date, finish=p.end_date, status=p.status))
    for m in records(Milestone):
        details[m.project_id].schedule.append(ScheduleEntry(
            id=m.id, name=m.name, kind="Milestone", planned=m.due_date, actual=m.completed_date, status=m.status))
    for d in records(Deadline):
        details[d.project_id].schedule.append(ScheduleEntry(
            id=d.id, name=d.title, kind="Deadline", planned=d.due_date, status=d.status))
    for project in details.values():
        project.schedule.sort(key=lambda r: (r.planned or r.start or r.finish or r.actual or date.max, r.name))
        project.deliverables.sort(key=lambda r: (r.name.casefold(), r.kind))
    return sorted(details.values(), key=lambda p: p.name.casefold())
