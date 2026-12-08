import {
  BookIcon,
  ChartIcon,
  CheckCircleIcon,
  ClipboardIcon,
  HelpIcon,
  HomeIcon,
  MenuIcon,
  MessageIcon,
  MicIcon,
  SettingsIcon,
  UsersIcon,
} from "@/components/icons";
import { MessagesBadge } from "@/components/messages-badge";
import type { StudentBadgeKey, StudentIconKey } from "@/lib/student-nav";

/*
  ربط مفاتيح سجل تنقّل الطالب (lib/student-nav.ts، بلا React) بمكوّناتها: الأيقونات
  والشارات. يشاركه هيكل الطالب وصفحة «المزيد» فلا يتكرّر الربط.
*/

export function studentIcon(key: StudentIconKey, size = 19): React.ReactNode {
  switch (key) {
    case "home":
      return <HomeIcon size={size} />;
    case "book":
      return <BookIcon size={size} />;
    case "clipboard":
      return <ClipboardIcon size={size} />;
    case "mic":
      return <MicIcon size={size} />;
    case "chart":
      return <ChartIcon size={size} />;
    case "menu":
      return <MenuIcon size={size} />;
    case "message":
      return <MessageIcon size={size} />;
    case "users":
      return <UsersIcon size={size} />;
    case "check":
      return <CheckCircleIcon size={size} />;
    case "help":
      return <HelpIcon size={size} />;
    case "settings":
      return <SettingsIcon size={size} />;
  }
}

export function studentBadge(key?: StudentBadgeKey): React.ReactNode {
  switch (key) {
    case "messages":
      return <MessagesBadge role="student" />;
    default:
      return undefined;
  }
}
