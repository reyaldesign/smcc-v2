export const STATUSES = [
  { id: "idea", label: "Ideas" },
  { id: "approved", label: "Approved" },
  { id: "production", label: "In production" },
  { id: "done", label: "Done" },
] as const;
export const STATUS_IDS: string[] = [...STATUSES.map((s) => s.id), "rejected"];
