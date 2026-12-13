from pathlib import PurePath
from urllib.parse import quote

from fastapi.responses import Response
from fastapi import APIRouter, Depends, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.api.deps import get_current_user, get_db, require_document_owner, require_project_owner
from app.config import get_settings
from app.models.document import Document, SectionFile
from app.models.user import User
from app.services.client_overview import DOCUMENT_SECTIONS, SYSTEM_SECTIONS, canonical_section
from app.services.document_service import DocumentService
from app.workflows.document_processing import extract_requirements_from_document, process_uploaded_document

router = APIRouter(prefix="/documents", tags=["documents"])
settings = get_settings()


class DocumentOut(BaseModel):
    id: str
    project_id: str
    system_id: str | None
    name: str
    doc_type: str
    version: str
    status: str
    file_path: str

    model_config = {"from_attributes": True}


class ExtractedRequirementOut(BaseModel):
    req_code: str
    title: str
    description: str
    category: str


@router.get("", response_model=list[DocumentOut])
def list_documents(project_id: str = Depends(require_project_owner), db: Session = Depends(get_db)):
    return DocumentService(db).list_for_project(project_id)


@router.post("", response_model=DocumentOut)
async def upload_document(
    doc_type: str, file: UploadFile, project_id: str = Depends(require_project_owner),
    system_id: str | None = None, db: Session = Depends(get_db),
):
    import os

    dest_dir = os.path.join(settings.storage_root, "uploads", project_id)
    os.makedirs(dest_dir, exist_ok=True)
    dest_path = os.path.join(dest_dir, file.filename)
    with open(dest_path, "wb") as out:
        out.write(await file.read())
    return DocumentService(db).upload(
        project_id=project_id, name=file.filename, doc_type=doc_type, file_path=dest_path,
        system_id=system_id,
    )


@router.post("/section-files", response_model=DocumentOut, status_code=201)
async def upload_section_file(
    section: str, file: UploadFile, project_id: str = Depends(require_project_owner),
    user: User = Depends(get_current_user), db: Session = Depends(get_db),
):
    section = canonical_section(section)
    if section not in {*SYSTEM_SECTIONS.values(), *DOCUMENT_SECTIONS.values(), "General"}:
        raise HTTPException(422, "Select a valid deliverable section.")
    name = PurePath((file.filename or "").replace("\\", "/")).name
    if not name or len(name) > 255:
        raise HTTPException(422, "Choose a file with a name of 1 to 255 characters.")
    limit = 32 * 1024 * 1024
    if file.size is not None and file.size > limit:
        raise HTTPException(413, "The upload limit is 32 MB per file.")
    content = await file.read(limit + 1)
    if len(content) > limit:
        raise HTTPException(413, "The upload limit is 32 MB per file.")
    if not content:
        raise HTTPException(422, "The selected file is empty.")
    document = Document(project_id=project_id, name=name, doc_type="ATTACHMENT", file_path="",
                        uploaded_by_id=user.id, section_file=SectionFile(section=section, content=content))
    db.add(document)
    db.flush()
    process_uploaded_document(db, document)
    db.refresh(document)
    return document


@router.get("/{document_id}/section-file")
def download_section_file(document_id: str = Depends(require_document_owner), db: Session = Depends(get_db)):
    document = DocumentService(db).get(document_id)
    if document.section_file is None:
        raise HTTPException(404, "Section file not found.")
    return Response(document.section_file.content, media_type="application/octet-stream", headers={
        "Content-Disposition": "attachment; filename*=UTF-8''" + quote(document.name, safe=""),
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
    })


@router.delete("/{document_id}")
def delete_document(document_id: str = Depends(require_document_owner), db: Session = Depends(get_db)):
    deleted_requirements = DocumentService(db).delete(document_id)
    return {"deleted": document_id, "deleted_requirements": deleted_requirements}


@router.post("/{document_id}/extract-requirements", response_model=list[ExtractedRequirementOut])
def extract_requirements(document_id: str = Depends(require_document_owner), db: Session = Depends(get_db)):
    """Parses the document and returns AI-extracted candidate requirements for
    review -- nothing is persisted here. The frontend creates a Requirement
    row (via the existing POST /requirements) for each one the user accepts."""
    document = DocumentService(db).get(document_id)
    try:
        return extract_requirements_from_document(db, document)
    except ValueError as exc:
        raise HTTPException(400, str(exc)) from exc
