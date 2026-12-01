import { apiClient } from "./client";

/** One agent proposal (marketflow-api custom_agents/proposals.go). */
export interface AgentProposal {
  id: string;
  agent_id: string;
  agent_name: string;
  run_id: string;
  tool: string;
  summary: string;
  reason?: string;
  args: Record<string, unknown>;
  status: "pending" | "approving" | "done" | "opened" | "dismissed" | "expired" | "failed";
  created_at: string;
  expires_at: string;
  decided_at?: string;
  result?: { message?: string; open_path?: string; brief_id?: string; version_id?: string; runs?: string[] };
}

/** The content planner's settings (PUT /agents/custom/{id}/planner). */
export interface PlannerSettings {
  handoff_agent_id?: string;
  platforms?: string[];
  weekday: number;
  time: string;
}

export const customAgentsApi = {
  list: () => apiClient.get("/api/v1/agents/custom"),
  get: (id: string) => apiClient.get(`/api/v1/agents/custom/${id}`),
  create: (data: Record<string,unknown>) => apiClient.post("/api/v1/agents/custom", data),
  update: (id: string, data: Record<string,unknown>) => apiClient.put(`/api/v1/agents/custom/${id}`, data),
  delete: (id: string) => apiClient.delete(`/api/v1/agents/custom/${id}`),
  listRuns: (id: string) => apiClient.get(`/api/v1/agents/custom/${id}/runs`),
  triggerRun: (id: string) => apiClient.post(`/api/v1/agents/custom/${id}/run`),
  putPlanner: (id: string, data: PlannerSettings) => apiClient.put(`/api/v1/agents/custom/${id}/planner`, data),
  listProposals: (status = "pending") =>
    apiClient.get<{ proposals: AgentProposal[] }>(`/api/v1/agents/proposals?status=${encodeURIComponent(status)}`),
  approveProposal: (id: string) => apiClient.post<AgentProposal>(`/api/v1/agents/proposals/${id}/approve`),
  dismissProposal: (id: string) => apiClient.post<AgentProposal>(`/api/v1/agents/proposals/${id}/dismiss`),
};
