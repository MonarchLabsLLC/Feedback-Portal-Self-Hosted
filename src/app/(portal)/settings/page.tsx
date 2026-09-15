"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Bell, Mail, MessageSquare, AtSign, ArrowRight, Smartphone, Loader2 } from "lucide-react";
import { useNotificationPreferences } from "@/hooks/use-notifications";
import { toast } from "sonner";

export default function SettingsPage() {
  const { preferences, isLoading, isSaving, updatePreferences } = useNotificationPreferences();

  const handleToggle = async (key: string, value: boolean) => {
    const success = await updatePreferences({ [key]: value });
    if (success) {
      toast.success("Preferences updated");
    }
  };



  if (isLoading) {
    return (
      <div className="space-y-6 max-w-2xl">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
          <p className="text-muted-foreground">
            Manage your notification preferences and account settings.
          </p>
        </div>
        <Card>
          <CardHeader>
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-72 mt-2" />
          </CardHeader>
          <CardContent className="space-y-6">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex items-center justify-between">
                <div className="space-y-2">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-3 w-48" />
                </div>
                <Skeleton className="h-6 w-11 rounded-full" />
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-2xl">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Settings</h1>
        <p className="text-muted-foreground">
          Manage your notification preferences and account settings.
        </p>
      </div>

      {/* Notification Channels */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Bell className="h-5 w-5" />
            Notification Channels
          </CardTitle>
          <CardDescription>
            Choose how you want to receive notifications. These are your default settings for new issues you follow.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label className="text-base flex items-center gap-2">
                <Bell className="h-4 w-4 text-muted-foreground" />
                In-App Notifications
              </Label>
              <p className="text-sm text-muted-foreground">
                Show notifications in the app&apos;s notification center.
              </p>
            </div>
            <Switch
              checked={preferences?.inAppEnabled ?? true}
              onCheckedChange={(checked) => handleToggle("inAppEnabled", checked)}
              disabled={isSaving}
            />
          </div>

          <Separator />

          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <Label className="text-base flex items-center gap-2">
                <Mail className="h-4 w-4 text-muted-foreground" />
                Email Notifications
              </Label>
              <p className="text-sm text-muted-foreground">
                Receive email updates when issues you&apos;re following have new activity.
              </p>
            </div>
            <Switch
              checked={preferences?.emailEnabled ?? true}
              onCheckedChange={(checked) => handleToggle("emailEnabled", checked)}
              disabled={isSaving}
            />
          </div>

        </CardContent>
      </Card>

      {/* Notification Events */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <MessageSquare className="h-5 w-5" />
            Notification Events
          </CardTitle>
          <CardDescription>
            Choose which events trigger notifications for issues you&apos;re following.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-sm font-medium">Status Changes</p>
                <p className="text-xs text-muted-foreground">
                  When an issue status is updated (e.g., Open → In Progress → Shipped)
                </p>
              </div>
            </div>
            <Switch
              checked={preferences?.statusChanges ?? true}
              onCheckedChange={(checked) => handleToggle("statusChanges", checked)}
              disabled={isSaving}
            />
          </div>

          <Separator />

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <MessageSquare className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-sm font-medium">New Comments</p>
                <p className="text-xs text-muted-foreground">
                  When someone comments on an issue you&apos;re following
                </p>
              </div>
            </div>
            <Switch
              checked={preferences?.newComments ?? true}
              onCheckedChange={(checked) => handleToggle("newComments", checked)}
              disabled={isSaving}
            />
          </div>

          <Separator />

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Bell className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-sm font-medium">Staff Replies</p>
                <p className="text-xs text-muted-foreground">
                  When a staff member responds to your issue
                </p>
              </div>
            </div>
            <Switch
              checked={preferences?.staffReplies ?? true}
              onCheckedChange={(checked) => handleToggle("staffReplies", checked)}
              disabled={isSaving}
            />
          </div>

          <Separator />

          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <AtSign className="h-4 w-4 text-muted-foreground" />
              <div>
                <p className="text-sm font-medium">Mentions</p>
                <p className="text-xs text-muted-foreground">
                  Reserved preference; automatic mention detection is not included in this starter
                </p>
              </div>
            </div>
            <Switch
              checked={preferences?.mentions ?? true}
              onCheckedChange={(checked) => handleToggle("mentions", checked)}
              disabled={isSaving}
            />
          </div>
        </CardContent>
      </Card>

      {/* Info Card */}
      <Card>
        <CardContent className="pt-6">
          <p className="text-sm text-muted-foreground">
            These are your default notification preferences. You can customize notifications
            for individual issues using the Follow button on each issue page.
          </p>
        </CardContent>
      </Card>

      {/* Saving indicator */}
      {isSaving && (
        <div className="fixed bottom-4 right-4 bg-background border rounded-lg shadow-lg px-4 py-2 flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" />
          <span className="text-sm">Saving...</span>
        </div>
      )}
    </div>
  );
}
