type Listener = () => void;

const listeners = new Set<Listener>();

export const listingsRefreshBus = {
  subscribe(listener: Listener): () => void {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  },

  notifyChanged(): void {
    for (const listener of listeners) {
      listener();
    }
  },
};
