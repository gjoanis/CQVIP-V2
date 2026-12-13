from pathlib import PurePath
from urllib.parse import quote
from typing import Literal

from fastapi import APIRouter, Depends, Form, HTTPException, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db
from app.models.document import DocumentTemplate
from app.models.user import User

router = APIRouter(prefix="/document-templates", tags=["document templates"])
MAX_BYTES = 32 * 1024 * 1024


Location = Literal["Planning", "Equipment validation", "Risk analysis and traceability", "SOPs & Work Instructions",
                   "Cleaning Validation", "Process Validation"]


class TemplateLocation(BaseModel):
    location: Location


class TemplateOut(BaseModel):
    id: str
    title: str
    filename: str
    location: Location | None

    model_config = {"from_attributes": True}


@router.get("", response_model=list[TemplateOut])
def list_templates(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return db.scalars(select(DocumentTemplate).where(DocumentTemplate.owner_id == user.id)
                      .order_by(DocumentTemplate.title, DocumentTemplate.id)).all()


@router.post("", response_model=TemplateOut, status_code=201)
async def add_template(file: UploadFile, title: str = Form(""), location: Location | None = Form(None),
                       user: User = Depends(get_current_user),
                       db: Session = Depends(get_db)):
    filename = PurePath((file.filename or "").replace("\\", "/")).name
    title = title.strip() or PurePath(filename).stem
    if not filename or not title or max(len(filename), len(title)) > 255:
        raise HTTPException(422, "File and template names must be 1–255 characters.")
    if file.size is not None and file.size > MAX_BYTES:
        raise HTTPException(413, "The limit is 32 MB per template.")
    content = await file.read(MAX_BYTES + 1)
    if len(content) > MAX_BYTES:
        raise HTTPException(413, "The limit is 32 MB per template.")
    if not content:
        raise HTTPException(422, "Choose a nonempty file.")
    template = DocumentTemplate(owner_id=user.id, title=title, location=location, filename=filename, content=content)
    db.add(template)
    db.commit()
    return template


@router.get("/{template_id}/download")
def download_template(template_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    template = db.scalar(select(DocumentTemplate).where(DocumentTemplate.id == template_id,
                                                         DocumentTemplate.owner_id == user.id))
    if template is None:
        raise HTTPException(404, "Template not found.")
    return Response(template.content, media_type="application/octet-stream", headers={
        "Content-Disposition": "attachment; filename*=UTF-8''" + quote(template.filename, safe=""),
        "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
    })

@router.patch("/{template_id}", response_model=TemplateOut)
def move_template(template_id: str, payload: TemplateLocation, user: User = Depends(get_current_user),
                  db: Session = Depends(get_db)):
    template = db.scalar(select(DocumentTemplate).where(DocumentTemplate.id == template_id,
                                                         DocumentTemplate.owner_id == user.id))
    if template is None:
        raise HTTPException(404, "Template not found.")
    template.location = payload.location
    db.commit()
    return template
