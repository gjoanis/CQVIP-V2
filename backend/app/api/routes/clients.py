from datetime import date
from uuid import NAMESPACE_URL, uuid5

from sqlalchemy import select
from app.models import Client, Project
from app.services.project_service import ProjectService

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db, require_project_owner
from app.models.user import User
from app.services.client_overview import ProjectDetail, project_details
from app.services.section_schedule import SECTIONS, portfolio, save_dates
from app.services.client_service import ClientService

router = APIRouter(prefix="/clients", tags=["clients"])


class ClientIn(BaseModel):
    name: str
    industry: str = ""
    contact_name: str = ""
    contact_email: str = ""
    address: str = ""
    notes: str = ""


class ClientOut(ClientIn):
    id: str

    model_config = {"from_attributes": True}


@router.get("", response_model=list[ClientOut])
def list_clients(db: Session = Depends(get_db)):
    return ClientService(db).list_all()


@router.post("", response_model=ClientOut)
def create_client(payload: ClientIn, db: Session = Depends(get_db)):
    return ClientService(db).create(**payload.model_dump())


@router.get("/{client_id}", response_model=ClientOut)
def get_client(client_id: str, db: Session = Depends(get_db)):
    return ClientService(db).get(client_id)


@router.put("/{client_id}", response_model=ClientOut)
def update_client(client_id: str, payload: ClientIn, db: Session = Depends(get_db)):
    return ClientService(db).update(client_id, **payload.model_dump())


@router.delete("/{client_id}", status_code=204)
def delete_client(client_id: str, db: Session = Depends(get_db)):
    ClientService(db).delete(client_id)


class ClientOverview(BaseModel):
    client: ClientOut
    projects: list[ProjectDetail]


@router.get("/{client_id}/overview", response_model=ClientOverview)
def client_overview(client_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    client = ClientService(db).get(client_id)
    return ClientOverview(client=ClientOut.model_validate(client), projects=project_details(db, user.id, client_id))


class SectionDates(BaseModel):
    name: str
    start: date | None
    deadline: date | None


@router.get("/schedules/portfolio")
def client_schedules(client_id: str | None = None, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return portfolio(db, user.id, client_id)


@router.put("/schedules/{project_id}", status_code=204)
def update_section_dates(payload: SectionDates, project_id: str = Depends(require_project_owner),
                         db: Session = Depends(get_db)):
    if payload.name not in SECTIONS:
        raise HTTPException(422, "Unknown deliverable section.")
    if payload.start and payload.deadline and payload.deadline < payload.start:
        raise HTTPException(422, "Deadline must be on or after the start date.")
    save_dates(db, project_id, payload.name, payload.start, payload.deadline)

@router.put("/{client_id}/deliverable-workspace")
def deliverable_workspace(client_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    client = db.scalar(select(Client).where(Client.id == client_id).with_for_update())
    if client is None:
        raise HTTPException(404, "Client not found.")
    key = uuid5(NAMESPACE_URL, f"cqvip:client-deliverables:{user.id}:{client_id}").hex
    project = db.get(Project, key)
    if project is None:
        project = ProjectService(db).create(id=key, code=f"DEL-{key}", name="Client deliverables",
            client_id=client_id, owner_id=user.id, actor_user_id=user.id)
    return {"id": project.id}
