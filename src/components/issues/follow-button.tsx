"use client";

import { useState, useCallback } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Separator } from "@/components/ui/separator";
import {
  Star,
  ChevronDown,
  Bell,
  Mail,
  MessageSquare,
  Loader2,
} from "lucide-react";
import { cn } from "@/lib/utils";

interface FollowButtonProps {
  issueId: string;
  isFollowing: boolean;
  followersCount?: number;
  preferences?: {
    inAppEnabled: boolean;
    emailEnabled: boolean;
  };
  onFollowChange?: (isFollowing: boolean) => void;
  className?: string;
  variant?: "default" | "outline" | "ghost";
  size?: "default" | "sm" | "lg";
  showCount?: boolean;
}

export function FollowButton({
  issueId,
  isFollowing: initialIsFollowing,
  followersCount: initialCount = 0,
  preferences: initialPreferences,
  onFollowChange,
  className,
  variant = "outline",
  size = "default",
  showCount = true,
}: FollowButtonProps) {
  const [isFollowing, setIsFollowing] = useState(initialIsFollowing);
  const [followersCount, setFollowersCount] = useState(initialCount);
  const [preferences, setPreferences] = useState(
    initialPreferences || {
      inAppEnabled: true,
      emailEnabled: true,
    }
  );
  const [isLoading, setIsLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);

  const handleFollow = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/issues/${issueId}/watch`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(preferences),
      });

      const data = await res.json();
      if (data.success) {
        setIsFollowing(true);
        setFollowersCount(data.data.watchersCount);
        if (data.data.preferences) {
          setPreferences(data.data.preferences);
        }
        onFollowChange?.(true);
        toast.success("You are now following this issue");
      } else {
        toast.error(data.error || "Failed to follow issue");
      }
    } catch (error) {
      console.error("Error following issue:", error);
      toast.error("Failed to follow issue");
    } finally {
      setIsLoading(false);
    }
  }, [issueId, preferences, onFollowChange]);

  const handleUnfollow = useCallback(async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/issues/${issueId}/watch`, {
        method: "DELETE",
      });

      const data = await res.json();
      if (data.success) {
        setIsFollowing(false);
        setFollowersCount(data.data.watchersCount);
        onFollowChange?.(false);
        setIsOpen(false);
        toast.success("You are no longer following this issue");
      } else {
        toast.error(data.error || "Failed to unfollow issue");
      }
    } catch (error) {
      console.error("Error unfollowing issue:", error);
      toast.error("Failed to unfollow issue");
    } finally {
      setIsLoading(false);
    }
  }, [issueId, onFollowChange]);

  const handlePreferenceChange = useCallback(
    async (key: keyof typeof preferences, value: boolean) => {
      const newPreferences = { ...preferences, [key]: value };
      setPreferences(newPreferences);

      // If following, update preferences on server
      if (isFollowing) {
        try {
          const res = await fetch(`/api/issues/${issueId}/watch`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ [key]: value }),
          });

          const data = await res.json();
          if (!data.success) {
            // Revert on failure
            setPreferences(preferences);
            toast.error("Failed to update notification preferences");
          }
        } catch (error) {
          console.error("Error updating preferences:", error);
          setPreferences(preferences);
          toast.error("Failed to update notification preferences");
        }
      }
    },
    [issueId, isFollowing, preferences]
  );

  // Not following - show Follow button
  if (!isFollowing) {
    return (
      <Button
        variant={variant}
        size={size}
        className={cn("gap-2", className)}
        onClick={handleFollow}
        disabled={isLoading}
      >
        {isLoading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Star className="h-4 w-4" />
        )}
        Follow
        {showCount && followersCount > 0 && (
          <span className="text-muted-foreground">({followersCount})</span>
        )}
      </Button>
    );
  }

  // Following - show dropdown with options
  return (
    <Popover open={isOpen} onOpenChange={setIsOpen}>
      <PopoverTrigger asChild>
        <Button
          variant={variant}
          size={size}
          className={cn("gap-2", className)}
          disabled={isLoading}
        >
          {isLoading ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Star className="h-4 w-4 fill-current text-yellow-500" />
          )}
          Following
          {showCount && followersCount > 0 && (
            <span className="text-muted-foreground">({followersCount})</span>
          )}
          <ChevronDown className="h-3 w-3 ml-1" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[240px] p-0">
        <div className="p-3">
          <p className="text-sm font-medium mb-2">Notify me via:</p>
          <div className="space-y-2">
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <Checkbox
                checked={preferences.inAppEnabled}
                onCheckedChange={(checked) =>
                  handlePreferenceChange("inAppEnabled", !!checked)
                }
              />
              <Bell className="h-4 w-4 text-muted-foreground" />
              In-App Notifications
            </label>
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <Checkbox
                checked={preferences.emailEnabled}
                onCheckedChange={(checked) =>
                  handlePreferenceChange("emailEnabled", !!checked)
                }
              />
              <Mail className="h-4 w-4 text-muted-foreground" />
              Email Notifications
            </label>

          </div>
        </div>
        <Separator />
        <div className="p-2">
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start text-muted-foreground hover:text-destructive"
            onClick={handleUnfollow}
            disabled={isLoading}
          >
            Unfollow
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
