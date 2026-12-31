"use client";

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import type { Member } from "@/lib/types";

interface AuthContextValue {
  member: Member | null;
  loading: boolean;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
  openAuthModal: (defaultTab?: "login" | "register") => void;
  closeAuthModal: () => void;
  authModalOpen: boolean;
  authModalTab: "login" | "register";
  setAuthModalTab: (tab: "login" | "register") => void;
}

const AuthContext = createContext<AuthContextValue>({
  member: null,
  loading: true,
  refresh: async () => {},
  logout: async () => {},
  openAuthModal: () => {},
  closeAuthModal: () => {},
  authModalOpen: false,
  authModalTab: "login",
  setAuthModalTab: () => {},
});

export function AuthProvider({
  initialMember,
  children,
}: {
  initialMember: Member | null;
  children: React.ReactNode;
}) {
  const [member, setMember] = useState<Member | null>(initialMember);
  const [loading, setLoading] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<"login" | "register">("login");

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/v1/auth/me", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setMember(data.member ?? null);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!initialMember) {
      void refresh();
    }
  }, [initialMember, refresh]);

  const logout = useCallback(async () => {
    await fetch("/api/v1/auth/logout", { method: "POST" });
    setMember(null);
  }, []);

  const openAuthModal = useCallback((defaultTab: "login" | "register" = "login") => {
    setAuthModalTab(defaultTab);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        member,
        loading,
        refresh,
        logout,
        openAuthModal,
        closeAuthModal,
        authModalOpen,
        authModalTab,
        setAuthModalTab,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
