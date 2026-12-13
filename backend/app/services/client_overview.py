from datetime import date

from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Deadline, Document, FmeaAnalysis, Milestone, ProjectPhase, Protocol, Report, ValidationActivity
from app.repositories.project_repository import ProjectRepository


class Deliverable(BaseModel):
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

    for d in records(Document):
        details[d.project_id].deliverables.append(Deliverable(
            id=d.id, name=d.name, kind="Document", status=d.status, reference=f"{d.doc_type} · v{d.version}"))
    for r in records(Report):
        details[r.project_id].deliverables.append(Deliverable(
            id=r.id, name=r.title, kind="Report", status="Generated", reference=r.generated_at.date().isoformat()))
    for f in records(FmeaAnalysis):
        details[f.project_id].deliverables.append(Deliverable(id=f.id, name=f.title, kind="FMEA", status=f.status))
    protocols = select(Protocol, ValidationActivity).join(Protocol.validation_activity).where(ValidationActivity.project_id.in_(ids))
    for p, activity in db.execute(protocols):
        details[activity.project_id].deliverables.append(Deliverable(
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
