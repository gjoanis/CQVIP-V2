from __future__ import annotations

from typing import Optional

from sqlalchemy import ForeignKey, LargeBinary, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, IDMixin, TimestampMixin
from app.models.enums import DocumentStatus


class Document(Base, IDMixin, TimestampMixin):
    __tablename__ = "documents"

    project_id: Mapped[str] = mapped_column(ForeignKey("projects.id"), index=True)
    system_id: Mapped[Optional[str]] = mapped_column(ForeignKey("systems.id"), nullable=True)
    uploaded_by_id: Mapped[Optional[str]] = mapped_column(ForeignKey("users.id"), nullable=True)
    name: Mapped[str] = mapped_column(String(255))
    doc_type: Mapped[str] = mapped_column(String(50))  # URS, FS, DS, HDS, SDS, FAT, SAT, IQ, OQ, PQ, ...
    version: Mapped[str] = mapped_column(String(20), default="1.0")
    file_path: Mapped[str] = mapped_column(String(1000))
    checksum: Mapped[str] = mapped_column(String(128), default="")
    status: Mapped[DocumentStatus] = mapped_column(default=DocumentStatus.DRAFT)

    requirements: Mapped[list["Requirement"]] = relationship(back_populates="document")

    section_file: Mapped[Optional["SectionFile"]] = relationship(cascade="all, delete-orphan")


class SectionFile(Base):
    __tablename__ = "document_section_files"

    document_id: Mapped[str] = mapped_column(ForeignKey("documents.id", ondelete="CASCADE"), primary_key=True)
    section: Mapped[str] = mapped_column(String(100))
    content: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)


class DocumentTemplate(Base, IDMixin, TimestampMixin):
    __tablename__ = "document_templates"

    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    title: Mapped[str] = mapped_column(String(255))
    location: Mapped[Optional[str]] = mapped_column(String(64), nullable=True)
    filename: Mapped[str] = mapped_column(String(255))
    content: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)


class IntakeFile(Base, IDMixin, TimestampMixin):
    __tablename__ = "client_intake_files"

    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)
    client_id: Mapped[str] = mapped_column(ForeignKey("clients.id", ondelete="CASCADE"), index=True)
    filename: Mapped[str] = mapped_column(String(255))
    preview: Mapped[str] = mapped_column(String(1200))
    suggestion: Mapped[str] = mapped_column(String(100))
    content: Mapped[bytes] = mapped_column(LargeBinary, deferred=True)
