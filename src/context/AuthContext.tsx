import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { useTranslation } from 'react-i18next';
import { apiRequest, setApiAuthToken } from '../lib/api';
import { DriverProfile, LangCode, NotificationItem, ThemeMode, UserProfile, Vehicle } from '../types';
import { useTheme } from './ThemeContext';
import { useToast } from './ToastContext';

interface AuthContextValue {
  token: string | null;
  user: UserProfile | null;
  driver: DriverProfile | null;
  vehicles: Vehicle[];
  notifications: NotificationItem[];
  unreadCount: number;
  socket: Socket | null;
  authLoading: boolean;
  welcomePopupOpen: boolean;
  setWelcomePopupOpen: (open: boolean) => void;
  setSession: (payload: {
    token: string;
    user: UserProfile;
    driver?: DriverProfile | null;
    vehicles?: Vehicle[];
    isNewRegistration?: boolean;
  }) => void;
  refreshProfile: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  updateLanguagePreference: (lang: LangCode) => Promise<void>;
  updateThemePreference: (theme: ThemeMode) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const { i18n } = useTranslation();
  const { setTheme } = useTheme();
  const { showToast } = useToast();

  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [driver, setDriver] = useState<DriverProfile | null>(null);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [authLoading, setAuthLoading] = useState(true);
  const [welcomePopupOpen, setWelcomePopupOpen] = useState(false);

  const socketRef = useRef<Socket | null>(null);
  const [socketState, setSocketState] = useState<Socket | null>(null);

  const refreshNotifications = useCallback(async () => {
    if (!token) return;
    try {
      const data = await apiRequest<{ notifications: NotificationItem[] }>('/api/notifications');
      setNotifications(data.notifications || []);
    } catch {
      // ignore transient errors
    }
  }, [token]);

  const refreshProfile = useCallback(async () => {
    if (!token) return;
    try {
      const data = await apiRequest<{
        token?: string;
        user: UserProfile;
        driver: DriverProfile | null;
        vehicles: Vehicle[];
      }>('/api/auth/me');
      if (data.token) {
        setApiAuthToken(data.token);
        setToken(data.token);
      }
      setUser(data.user);
      setDriver(data.driver || null);
      setVehicles(data.vehicles || []);
    } catch {
      // ignore
    }
  }, [token]);

  const setSession = useCallback(
    (payload: {
      token: string;
      user: UserProfile;
      driver?: DriverProfile | null;
      vehicles?: Vehicle[];
      isNewRegistration?: boolean;
    }) => {
      setApiAuthToken(payload.token);
      setToken(payload.token);
      setUser(payload.user);
      setDriver(payload.driver || null);
      setVehicles(payload.vehicles || []);

      if (payload.user.preferredLanguage && payload.user.preferredLanguage !== i18n.language) {
        i18n.changeLanguage(payload.user.preferredLanguage);
        localStorage.setItem('commuteshare_lang', payload.user.preferredLanguage);
      }
      if (payload.user.preferredTheme) {
        setTheme(payload.user.preferredTheme);
      }
      if (payload.isNewRegistration) {
        setWelcomePopupOpen(true);
      }
    },
    [i18n, setTheme]
  );

  // Restore session from server HttpOnly cookie on load if Remember Me was active
  useEffect(() => {
    let active = true;
    apiRequest<{ token?: string; user: UserProfile; driver: DriverProfile | null; vehicles: Vehicle[] }>('/api/auth/me')
      .then((data) => {
        if (!active || !data?.user) return;
        if (data.token) {
          setApiAuthToken(data.token);
          setToken(data.token);
        }
        setUser(data.user);
        setDriver(data.driver || null);
        setVehicles(data.vehicles || []);
      })
      .catch(() => {
        // Not logged in
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setApiAuthToken(null);
    setToken(null);
    setUser(null);
    setDriver(null);
    setVehicles([]);
    setNotifications([]);
    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
      setSocketState(null);
    }
  }, []);

  useEffect(() => {
    if (!token) return;
    refreshNotifications();

    const s = io({
      path: '/socket.io',
      auth: { token },
    });

    s.on('notification:new', (notif: NotificationItem) => {
      setNotifications((prev) => {
        if (prev.some((n) => n._id === notif._id)) return prev;
        return [notif, ...prev];
      });
      showToast(notif.title, 'info');
    });

    socketRef.current = s;
    setSocketState(s);

    return () => {
      s.disconnect();
      socketRef.current = null;
      setSocketState(null);
    };
  }, [token, refreshNotifications, showToast]);

  const markNotificationRead = async (id: string) => {
    await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
  };

  const markAllNotificationsRead = async () => {
    await apiRequest('/api/notifications/read-all', { method: 'PATCH' });
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
  };

  const updateLanguagePreference = async (lang: LangCode) => {
    await i18n.changeLanguage(lang);
    localStorage.setItem('commuteshare_lang', lang);
    if (token) {
      try {
        const res = await apiRequest<{ user: UserProfile }>('/api/auth/profile', {
          method: 'PUT',
          body: JSON.stringify({ preferredLanguage: lang }),
        });
        setUser(res.user);
      } catch {
        // ignore if guest
      }
    }
  };

  const updateThemePreference = async (nextTheme: ThemeMode) => {
    setTheme(nextTheme);
    if (token) {
      try {
        const res = await apiRequest<{ user: UserProfile }>('/api/auth/profile', {
          method: 'PUT',
          body: JSON.stringify({ preferredTheme: nextTheme }),
        });
        setUser(res.user);
      } catch {
        // ignore
      }
    }
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <AuthContext.Provider
      value={{
        token,
        user,
        driver,
        vehicles,
        notifications,
        unreadCount,
        socket: socketState,
        authLoading,
        welcomePopupOpen,
        setWelcomePopupOpen,
        setSession,
        refreshProfile,
        refreshNotifications,
        markNotificationRead,
        markAllNotificationsRead,
        updateLanguagePreference,
        updateThemePreference,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
