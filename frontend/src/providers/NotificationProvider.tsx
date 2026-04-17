/**
 * Notification Provider for in-app toast notifications and notification state
 */

import { createContext, useState, useCallback } from 'react';
import type { ReactNode } from 'react';
import { toast } from 'sonner';

export interface ToastNotification {
  id: string;
  type: 'success' | 'error' | 'info' | 'warning';
  title: string;
  message: string;
  duration?: number;
}

export interface NotificationContextType {
  notifications: ToastNotification[];
  addNotification: (notification: Omit<ToastNotification, 'id'>) => void;
  removeNotification: (id: string) => void;
  clearNotifications: () => void;
  showSuccess: (title: string, message: string, duration?: number) => void;
  showError: (title: string, message: string, duration?: number) => void;
  showInfo: (title: string, message: string, duration?: number) => void;
  showWarning: (title: string, message: string, duration?: number) => void;
}

// eslint-disable-next-line react-refresh/only-export-components
export const NotificationContext = createContext<NotificationContextType | undefined>(undefined);

interface NotificationProviderProps {
  children: ReactNode;
}

export function NotificationProvider({ children }: NotificationProviderProps) {
  const [notifications, setNotifications] = useState<ToastNotification[]>([]);

  const removeNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  }, []);

  const addNotification = useCallback((notification: Omit<ToastNotification, 'id'>) => {
    const id = `${Date.now()}-${Math.random()}`;
    const fullNotification: ToastNotification = {
      id,
      ...notification,
      duration: notification.duration ?? 4000,
    };

    setNotifications((prev) => [...prev, fullNotification]);

    // Show toast using Sonner
    switch (notification.type) {
      case 'success':
        toast.success(notification.title, {
          description: notification.message,
          duration: fullNotification.duration,
        });
        break;
      case 'error':
        toast.error(notification.title, {
          description: notification.message,
          duration: fullNotification.duration,
        });
        break;
      case 'warning':
        toast.warning(notification.title, {
          description: notification.message,
          duration: fullNotification.duration,
        });
        break;
      case 'info':
      default:
        toast.info(notification.title, {
          description: notification.message,
          duration: fullNotification.duration,
        });
        break;
    }

    // Auto-remove after duration
    if (fullNotification.duration && fullNotification.duration > 0) {
      setTimeout(() => {
        removeNotification(id);
      }, fullNotification.duration);
    }
  }, [removeNotification]);

  const clearNotifications = useCallback(() => {
    setNotifications([]);
  }, []);

  const showSuccess = useCallback(
    (title: string, message: string, duration?: number) => {
      addNotification({ type: 'success', title, message, duration });
    },
    [addNotification]
  );

  const showError = useCallback(
    (title: string, message: string, duration?: number) => {
      addNotification({ type: 'error', title, message, duration });
    },
    [addNotification]
  );

  const showInfo = useCallback(
    (title: string, message: string, duration?: number) => {
      addNotification({ type: 'info', title, message, duration });
    },
    [addNotification]
  );

  const showWarning = useCallback(
    (title: string, message: string, duration?: number) => {
      addNotification({ type: 'warning', title, message, duration });
    },
    [addNotification]
  );

  const contextValue: NotificationContextType = {
    notifications,
    addNotification,
    removeNotification,
    clearNotifications,
    showSuccess,
    showError,
    showInfo,
    showWarning,
  };

  return (
    <NotificationContext.Provider value={contextValue}>
      {children}
    </NotificationContext.Provider>
  );
}
