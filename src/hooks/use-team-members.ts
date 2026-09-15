"use client";

import { useState, useEffect, useCallback, useSyncExternalStore } from "react";

export interface TeamMemberItem {
  id: string;
  name: string;
  isActive: boolean;
}

export function useTeamMembers() {
  const [members, setMembers] = useState<TeamMemberItem[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchMembers = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/team-members");
      const data = await res.json();
      if (data.success) {
        setMembers(data.data.members);
      }
    } catch (error) {
      console.error("Failed to fetch team members:", error);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchMembers();
  }, [fetchMembers]);

  const activeMembers = members.filter((m) => m.isActive);

  return { members, activeMembers, loading, refetch: fetchMembers };
}

const IDENTITY_KEY = "feedback-portal-team-identity";

export function useMyTeamIdentity() {
  const myMemberId = useSyncExternalStore(subscribeIdentity, () => localStorage.getItem(IDENTITY_KEY), () => null);

  const setMyMemberId = useCallback((id: string | null) => {
    if (id) {
      localStorage.setItem(IDENTITY_KEY, id);
    } else {
      localStorage.removeItem(IDENTITY_KEY);
    }
    window.dispatchEvent(new Event("feedback-team-identity"));
  }, []);

  return { myMemberId, setMyMemberId };
}

function subscribeIdentity(listener: () => void) {
  window.addEventListener("storage", listener);
  window.addEventListener("feedback-team-identity", listener);
  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener("feedback-team-identity", listener);
  };
}
