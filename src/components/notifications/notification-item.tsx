"use client";

import Link from "next/link";
import { formatDistanceToNow } from "date-fns";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  ArrowRight,
  MessageSquare,
  GitMerge,
  Rocket,
  AtSign,
  UserCheck,
  Bell,
} from "lucide-react";
import { cn } from "@/lib/utils";
import type { NotificationItem as NotificationItemType, NotificationType } from "@/types";

interface NotificationItemProps {
  notification: NotificationItemType;
  onRead?: (id: string) => void;
}

const typeConfig: Record<
  NotificationType,
  { icon: typeof Bell; label: string; color: string }
> = {
  status_change: {
    icon: ArrowRight,
    label: "Status Updated",
    color: "text-blue-500",
  },
  new_comment: {
    icon: MessageSquare,
    label: "New Comment",
    color: "text-green-500",
  },
  staff_reply: {
    icon: UserCheck,
    label: "Staff Reply",
    color: "text-purple-500",
  },
  mention: {
    icon: AtSign,
    label: "Mentioned",
    color: "text-orange-500",
  },
  issue_merged: {
    icon: GitMerge,
    label: "Issue Merged",
    color: "text-yellow-500",
  },
  issue_shipped: {
    icon: Rocket,
    label: "Shipped",
    color: "text-emerald-500",
  },
};

export function NotificationItem({ notification, onRead }: NotificationItemProps) {
  const config = typeConfig[notification.type] || {
    icon: Bell,
    label: "Notification",
    color: "text-gray-500",
  };
  const Icon = config.icon;

  const handleClick = () => {
    if (!notification.isRead && onRead) {
      onRead(notification.id);
    }
  };

  const content = (
    <div
      className={cn(
        "flex gap-3 p-3 rounded-lg transition-colors cursor-pointer",
        notification.isRead
          ? "hover:bg-muted/50"
          : "bg-primary/5 hover:bg-primary/10"
      )}
      onClick={handleClick}
    >
      {/* Icon or Avatar */}
      <div className="relative shrink-0">
        {notification.actor ? (
          <Avatar className="h-9 w-9">
            <AvatarImage src={notification.actor.avatarUrl || undefined} />
            <AvatarFallback>
              {notification.actor.name?.[0] || notification.actor.email[0].toUpperCase()}
            </AvatarFallback>
          </Avatar>
        ) : (
          <div
            className={cn(
              "h-9 w-9 rounded-full flex items-center justify-center bg-muted",
              config.color
            )}
          >
            <Icon className="h-4 w-4" />
          </div>
        )}
        {/* Unread indicator */}
        {!notification.isRead && (
          <span className="absolute -top-0.5 -left-0.5 h-2.5 w-2.5 rounded-full bg-primary border-2 border-background" />
        )}
      </div>

      {/* Content */}
      <div className="flex-1 min-w-0">
        <p
          className={cn(
            "text-sm leading-tight",
            notification.isRead ? "text-muted-foreground" : "text-foreground font-medium"
          )}
        >
          {notification.title}
        </p>
        <p className="text-xs text-muted-foreground mt-0.5 line-clamp-2">
          {notification.body}
        </p>
        <p className="text-xs text-muted-foreground mt-1">
          {formatDistanceToNow(new Date(notification.createdAt), { addSuffix: true })}
        </p>
      </div>
    </div>
  );

  if (notification.link) {
    return (
      <Link href={notification.link} className="block">
        {content}
      </Link>
    );
  }

  return content;
}
