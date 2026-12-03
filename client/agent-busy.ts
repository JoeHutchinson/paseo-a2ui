/** Agent statuses during which a new prompt would interrupt or queue behind the running turn. */
export function isAgentWorking(status: string | null | undefined): boolean {
  return status === "running" || status === "initializing";
}

/** How long a sent event holds the buttons when the agent's turn is never seen starting. */
export const AWAIT_TURN_FALLBACK_MS = 10_000;
