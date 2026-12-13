import { useState, type ChangeEvent } from "react";
import { api, downloadFile } from "../services/apiClient";
import { deliverableProject } from "../services/clientDeliverables";
import type { DocumentItem } from "../types";

export function SectionUpload({ projectId, clientId, section, onSaved }: {
  projectId: string; clientId?: string; section: string; onSaved: (doc: DocumentItem) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (!files.length) return;
    setBusy(true);
    let saved = 0;
    const failures: string[] = [];
    for (const file of files) {
      setStatus(`Uploading ${file.name}…`);
      try {
        if (file.size > 32 * 1024 * 1024) throw new Error("Maximum file size is 32 MB.");
        const form = new FormData();
        form.append("file", file);
        const query = new URLSearchParams({ project_id: await deliverableProject(projectId, clientId), section });
        const doc = await api.upload<DocumentItem>(`/documents/section-files?${query}`, form);
        onSaved(doc);
        saved++;
      } catch (err) {
        failures.push(`${file.name}: ${err instanceof Error ? err.message : "Upload failed"}`);
      }
    }
    setBusy(false);
    setStatus([`${saved} of ${files.length} uploaded.`, ...failures].join(" "));
  }
  return <div className="form-row">
    <label> Add files <input aria-label={`Add files to ${section}`} type="file" multiple disabled={busy} onChange={upload} /></label>
    <small>32 MB per file</small>
    <span role="status">{status}</span>
  </div>;
}

export function SectionDownload({ id, name }: { id: string; name: string }) {
  const [error, setError] = useState("");
  async function download() {
    setError("");
    try { await downloadFile(`/documents/${id}/section-file`, name); }
    catch { setError("Download failed. Try again."); }
  }
  return <><button className="btn-link" type="button" onClick={download}>{name}</button>
    {error && <span role="alert">{error}</span>}</>;
}
