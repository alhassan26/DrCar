export type AlertButton = {
  text: string;
  onPress?: () => void | Promise<void>;
  role?: 'cancel' | 'destructive' | 'default';
};

export type AlertPayload = {
  title: string;
  message: string;
  buttons: AlertButton[];
};

type Listener = (payload: AlertPayload) => void;

class AlertEmitter {
  private listeners = new Set<Listener>();

  alert(title: string, message: string, buttons: AlertButton[] = [{ text: 'OK' }]) {
    const payload: AlertPayload = { title, message, buttons };
    this.listeners.forEach((cb) => {
      try {
        cb(payload);
      } catch (e) {
        if (__DEV__) console.warn('CustomAlert listener error:', e);
      }
    });
  }

  subscribe(cb: Listener) {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }
}

export const CustomAlert = new AlertEmitter();
