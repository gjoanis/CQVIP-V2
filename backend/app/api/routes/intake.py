from pathlib import PurePath
from urllib.parse import quote
from typing import get_args

from fastapi import APIRouter, Depends, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db, verify_project_access
from app.api.routes.document_templates import Location, MAX_BYTES
from app.models import Client, Project, User
from app.models.document import Document, DocumentTemplate, IntakeFile, SectionFile
from app.services.intake import sample_text, suggest
from app.services.section_schedule import SECTIONS
from app.workflows.audit_logging import log_action

router = APIRouter(prefix="/intake", tags=["client intake"])


class IntakeOut(BaseModel):
    id: str
    filename: str
    preview: str
    suggestion: str
    model_config = {"from_attributes": True}


class Destination(BaseModel):
    destination: str
    project_id: str | None = None


@router.get("/{client_id}", response_model=list[IntakeOut])
def list_pending(client_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(select(IntakeFile).where(IntakeFile.client_id == client_id, IntakeFile.owner_id == user.id)
                      .order_by(IntakeFile.created_at, IntakeFile.id)).all()


@router.post("/{client_id}", response_model=IntakeOut, status_code=201)
def receive(client_id: str, file: UploadFile, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if not db.get(Client, client_id):
        raise HTTPException(404, "Client not found.")
    filename = PurePath((file.filename or "").replace("\\", "/")).name
    if not filename or len(filename) > 255:
        raise HTTPException(422, "Choose a filename of 1 to 255 characters.")
    if file.size is not None and file.size > MAX_BYTES:
        raise HTTPException(413, "Maximum file size is 32 MB.")
    content = file.file.read(MAX_BYTES + 1)
    if len(content) > MAX_BYTES:
        raise HTTPException(413, "Maximum file size is 32 MB.")
    if not content:
        raise HTTPException(422, "File is empty.")
    text = sample_text(filename, content)
    row = IntakeFile(owner_id=user.id, client_id=client_id, filename=filename, content=content,
                     preview=text[:1200], suggestion=suggest(filename, text))
    db.add(row)
    db.commit()
    return row


@router.post("/{client_id}/{file_id}/file", status_code=204)
def file_reviewed(client_id: str, file_id: str, payload: Destination, user: User = Depends(get_current_user),
                  db: Session = Depends(get_db)):
    row = db.scalar(select(IntakeFile).where(IntakeFile.id == file_id, IntakeFile.client_id == client_id,
                                             IntakeFile.owner_id == user.id).with_for_update())
    if row is None:
        raise HTTPException(404, "File is no longer in this inbox.")
    kind, _, location = payload.destination.partition(":")
    if kind == "template" and location in get_args(Location):
        target = DocumentTemplate(owner_id=user.id, title=PurePath(row.filename).stem or row.filename,
                                  filename=row.filename, location=location, content=row.content)
    elif kind == "deliverable" and location in SECTIONS and payload.project_id:
        verify_project_access(payload.project_id, user, db)
        if db.get(Project, payload.project_id).client_id != client_id:
            raise HTTPException(422, "Choose a project belonging to this client.")
        target = Document(project_id=payload.project_id, name=row.filename, doc_type="ATTACHMENT", file_path="",
                          uploaded_by_id=user.id, section_file=SectionFile(section=location, content=row.content))
    else:
        raise HTTPException(422, "Choose a valid destination.")
    db.add(target)
    db.delete(row)
    db.flush()
    log_action(db, user_id=user.id, action="file_client_intake", entity_type=type(target).__name__,
               entity_id=target.id, details={"client_id": client_id, "destination": payload.destination})

@router.get("/{client_id}/{file_id}/download")
def download_pending(client_id: str, file_id: str, user: User = Depends(get_current_user),
                     db: Session = Depends(get_db)):
    row = db.scalar(select(IntakeFile).where(IntakeFile.id == file_id, IntakeFile.client_id == client_id,
                                             IntakeFile.owner_id == user.id))
    if row is None:
        raise HTTPException(404, "File is no longer in this inbox.")
    return Response(row.content, media_type="application/octet-stream", headers={
        "Content-Disposition": "attachment; filename*=UTF-8''" + quote(row.filename, safe=""),
        "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    })
