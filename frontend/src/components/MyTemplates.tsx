import { useState, type FormEvent } from "react";
import { api } from "../services/apiClient";

export interface Template { id: string; title: string; filename: string; location: string | null }

export function MyTemplates({ locations, defaultLocation, onAdded }: { defaultLocation?: string; locations: string[]; onAdded: (item: Template) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");
  async function add(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setError("");
    setStatus("");
    try {
      const template = await api.upload<Template>("/document-templates", new FormData(form));
      onAdded(template);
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
      <label className="form-row">Location<select name="location" defaultValue={defaultLocation ?? ""} required>
        <option value="" disabled>Select a location</option>
        {locations.map(name => <option key={name}>{name}</option>)}
      </select></label>
      <button className="btn" disabled={busy}>{busy ? "Adding…" : "Add template"}</button>
    </form>
    {error && <p role="alert">{error}</p>}
    <p role="status">{status}</p>
  </section>;
}
