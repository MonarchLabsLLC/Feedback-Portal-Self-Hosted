import { cn } from "@/lib/utils";

interface FeedbackPortalIconProps {
  className?: string;
  size?: number;
}

export function FeedbackPortalIcon({ className, size = 24 }: FeedbackPortalIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={cn("shrink-0", className)}
    >
      {/* Portal ring */}
      <circle
        cx="16"
        cy="16"
        r="12"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeDasharray="4 3"
      />
      {/* Inner glow circle */}
      <circle
        cx="16"
        cy="16"
        r="7"
        fill="currentColor"
        fillOpacity="0.15"
      />
      {/* Chat bubble / feedback symbol */}
      <path
        d="M12 13.5C12 12.6716 12.6716 12 13.5 12H18.5C19.3284 12 20 12.6716 20 13.5V16.5C20 17.3284 19.3284 18 18.5 18H17L15 20V18H13.5C12.6716 18 12 17.3284 12 16.5V13.5Z"
        fill="currentColor"
      />
      {/* Sparkle / magic element */}
      <circle cx="22" cy="10" r="1.5" fill="currentColor" />
      <circle cx="10" cy="22" r="1" fill="currentColor" fillOpacity="0.6" />
    </svg>
  );
}
