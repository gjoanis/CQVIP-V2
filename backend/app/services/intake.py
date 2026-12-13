from io import BytesIO
from itertools import islice
from pathlib import PurePath
import re
from zipfile import ZipFile

from docx import Document as WordFile
from openpyxl import load_workbook
from pypdf import PdfReader

from app.services.client_overview import deliverable_section


def sample_text(filename: str, content: bytes) -> str:
    suffix = PurePath(filename).suffix.lower()
    stream = BytesIO(content)
    try:
        if suffix in {".xlsx", ".docx"}:
            with ZipFile(stream) as archive:
                if sum(entry.file_size for entry in archive.infolist()) > 64 * 1024 * 1024:
                    return ""
            stream.seek(0)
        if suffix == ".pdf":
            reader = PdfReader(stream)
            chunks = ((page.extract_text() or "")[:6000] for page in islice(reader.pages, 5))
        elif suffix == ".docx":
            doc = WordFile(stream)
            chunks = [p.text for p in doc.paragraphs[:100]]
            for table in doc.tables[:3]:
                chunks.extend(cell.text for row in table.rows[:10] for cell in row.cells[:12])
        elif suffix == ".xlsx":
            book = load_workbook(stream, read_only=True, data_only=True)
            chunks = []
            try:
                for sheet in book.worksheets[:5]:
                    chunks.append(sheet.title)
                    for row in sheet.iter_rows(max_row=25, max_col=12, values_only=True):
                        chunks.extend(str(v)[:200] for v in row if v is not None)
            finally:
                book.close()
        elif suffix in {".txt", ".csv", ".tsv"}:
            chunks = [content[:24000].decode("utf-8-sig", errors="replace")]
        else:
            return ""
        return " ".join(" ".join(chunks).split())[:12000].replace("\x00", "")
    except Exception:
        # A scanned, encrypted or unreadable document can still be filed manually.
        return ""


def suggest(filename: str, text: str) -> str:
    for sample in (PurePath(filename).stem, text[:1600], text[1600:]):
        sample = sample.replace("_", " ")
        section = deliverable_section([], sample)
        if section != "General":
            return "deliverable:" + section
        if re.search(r"\b(cleaning validation|cleaning verification)\b", sample, re.I):
            return "template:Cleaning Validation"
        if re.search(r"\b(master validation plan|validation master plan|execution schedule|MVP|VMP)\b", sample, re.I):
            return "template:Planning"
        if re.search(r"\b(traceability matrix|requirements traceability)\b", sample, re.I):
            return "template:Risk analysis and traceability"
        if re.search(r"\b(IQ|OQ|IOQ|PQ|installation qualification|operational qualification|commissioning)\b", sample, re.I):
            return "deliverable:Equipment"
    return ""
