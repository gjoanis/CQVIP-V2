import { api } from "./apiClient";

export const deliverableSections = [
  "Design Specifications", "Room Design Specifications (RDS)",
  "Piping and Instrumentation Diagrams (P&ID)", "System Impact Assessment (SIA)",
  "Process FMEA (pFMEA)", "Facilities", "Utilities", "Equipment",
  "Computer System Validation (CSV)", "Process Validation", "SOPs & Work Instructions",
];

export async function deliverableProject(projectId: string, clientId?: string) {
  if (projectId) return projectId;
  if (!clientId) throw new Error("Select a client.");
  const workspace = await api.put<{ id: string }>(`/clients/${clientId}/deliverable-workspace`);
  return workspace.id;
}
