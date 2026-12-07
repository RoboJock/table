export type ConnectionState = {
  online: boolean;
  synced: boolean;
};

export function connectionMessage(state: ConnectionState): string | null {
  if (!state.online) {
    return "You're offline. Edits will sync when you're back.";
  }
  if (!state.synced) {
    return "Syncing your latest changes…";
  }
  return null;
}
