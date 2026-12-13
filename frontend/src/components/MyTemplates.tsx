import { useEffect, useState, type FormEvent } from "react";
import { api, downloadFile } from "../services/apiClient";

interface Template { id: string; title: string; filename: string }

export function MyTemplates() {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  useEffect(() => {
    let active = true;
    api.get<Template[]>("/document-templates")
      .then(rows => { if (active) setTemplates(rows); })
      .catch(err => { if (active) setError(err.message || "Could not load templates."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const template = await api.upload<Template>("/document-templates", new FormData(form));
      setTemplates(rows => [...rows, template].sort((a, b) => a.title.localeCompare(b.title)));
      form.reset();
      setStatus(`Added ${template.title}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add template.");
    } finally {
      setBusy(false);
    }
  }
  return <section>
    <h2>My templates</h2>
    <form className="form-inline" onSubmit={add}>
      <label className="form-row">Template name (optional)<input name="title" maxLength={255} /></label>
      <label className="form-row">Template file (up to 32 MB)<input name="file" type="file" required /></label>
      <button className="btn" disabled={busy || loading}>{busy ? "Adding…" : "Add template"}</button>
    </form>
    {error && <p role="alert">{error}</p>}
    <p role="status">{loading ? "Loading templates…" : status}</p>
    {!!templates.length && <ul>{templates.map(template => <li key={template.id}>
      <button className="btn-link" onClick={async () => {
        try { await downloadFile(`/document-templates/${template.id}/download`, template.filename); }
        catch { setError("Could not download the template."); }
      }}>{template.title}</button>
    </li>)}</ul>}
  </section>;
}
