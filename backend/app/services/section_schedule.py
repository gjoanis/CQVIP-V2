from datetime import date
from uuid import NAMESPACE_URL, uuid5

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Client, Deadline, Milestone, Project, ProjectPhase, ValidationActivity
from app.services.client_overview import deliverable_section

SECTIONS = (
    "Design Specifications", "Room Design Specifications (RDS)",
    "Piping and Instrumentation Diagrams (P&ID)", "System Impact Assessment (SIA)",
    "Process FMEA (pFMEA)", "Facilities", "Utilities", "Equipment",
    "Computer System Validation (CSV)", "Process Validation", "SOPs & Work Instructions",
)


def phase_id(project_id: str, section: str) -> str:
    key = "Computer System Validation" if section == "Computer System Validation (CSV)" else section
    return str(uuid5(NAMESPACE_URL, f"cqvip:section-schedule:{project_id}:{key}"))


def portfolio(db: Session, owner_id: str, client_id: str | None = None):
    projects = {}
    query = (
        select(Project, Client.name).join(Client, Project.client_id == Client.id)
        .where(Project.owner_id == owner_id).order_by(Client.name, Project.name, Project.id)
    )
    if client_id is not None:
        query = query.where(Project.client_id == client_id)
    for project, client_name in db.execute(query):
        projects[project.id] = dict(id=project.id, name=project.name, client_id=project.client_id,
                                    client_name=client_name, dates={})
    if not projects:
        return []
    tasks = {}
    explicit = {}
    for model, label, start, due in (
        (ProjectPhase, ProjectPhase.name, ProjectPhase.start_date, ProjectPhase.end_date),
        (ValidationActivity, ValidationActivity.name, ValidationActivity.start_date, ValidationActivity.planned_date),
        (Deadline, Deadline.title, None, Deadline.due_date),
        (Milestone, Milestone.name, None, Milestone.due_date),
    ):
        query = select(model.project_id, model.id, label, start, due).where(model.project_id.in_(projects))
        for pid, record_id, name, begin, finish in db.execute(query):
            section = name if name in SECTIONS else deliverable_section([], name)
            if model is ProjectPhase and record_id == phase_id(pid, section):
                explicit[pid, section] = (begin, finish)
                continue
            if name == "Facilities & Utilities":
                for shared in ("Facilities", "Utilities"):
                    tasks.setdefault((pid, shared), []).append(dict(id=record_id, name=name, start=begin, deadline=finish))
                    dates = projects[pid]["dates"]
                    first, last = dates.get(shared, (None, None))
                    dates[shared] = (min(filter(None, (begin, first)), default=None), max(filter(None, (finish, last)), default=None))
                continue
            tasks.setdefault((pid, section), []).append(dict(id=record_id, name=name, start=begin, deadline=finish))
            dates = projects[pid]["dates"]
            first, last = dates.get(section, (None, None))
            dates[section] = (min(filter(None, (begin, first)), default=None),
                              max(filter(None, (finish, last)), default=None))
    for pid, project in projects.items():
        dates = project.pop("dates")
        project["sections"] = []
        for section in SECTIONS:
            start, deadline = explicit.get((pid, section), dates.get(section, (None, None)))
            project["sections"].append(dict(name=section, start=start, deadline=deadline,
                tasks=sorted(tasks.get((pid, section), []), key=lambda task: (task["start"] or task["deadline"] or date.max, task["name"]))))
    return list(projects.values())


def save_dates(db: Session, project_id: str, section: str, start: date | None, deadline: date | None):
    db.execute(select(Project.id).where(Project.id == project_id).with_for_update())
    key = phase_id(project_id, section)
    phase = db.get(ProjectPhase, key)
    if phase is None:
        phase = ProjectPhase(id=key, project_id=project_id, name=section, sequence=SECTIONS.index(section))
        db.add(phase)
    phase.start_date = start
    phase.end_date = deadline
    db.commit()
