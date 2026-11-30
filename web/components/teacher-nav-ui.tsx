import {
  BookIcon,
  CalendarIcon,
  ChartIcon,
  ClipboardIcon,
  HelpIcon,
  HomeIcon,
  MailIcon,
  MenuIcon,
  MessageIcon,
  MicIcon,
  SearchIcon,
  SettingsIcon,
  ShuffleIcon,
  StarIcon,
  UsersIcon,
} from "@/components/icons";
import { MessagesBadge } from "@/components/messages-badge";
import { NewWardBadge } from "@/components/new-ward-badge";
import { PendingRecitationsBadge } from "@/components/pending-recitations-badge";
import type { TeacherBadgeKey, TeacherIconKey } from "@/lib/teacher-nav";

/*
  ربط مفاتيح سجل التنقّل (lib/teacher-nav.ts، بلا React) بمكوّناتها: الأيقونات
  والشارات. يشاركه هيكل المعلّم وصفحة «المزيد» وتبويبات الأوراد فلا يتكرّر الربط.
*/

export function teacherIcon(key: TeacherIconKey, size = 19): React.ReactNode {
  switch (key) {
    case "home":
      return <HomeIcon size={size} />;
    case "clipboard":
      return <ClipboardIcon size={size} />;
    case "book":
      return <BookIcon size={size} />;
    case "users":
      return <UsersIcon size={size} />;
    case "menu":
      return <MenuIcon size={size} />;
    case "calendar":
      return <CalendarIcon size={size} />;
    case "shuffle":
      return <ShuffleIcon size={size} />;
    case "chart":
      return <ChartIcon size={size} />;
    case "star":
      return <StarIcon size={size} />;
    case "search":
      return <SearchIcon size={size} />;
    case "mail":
      return <MailIcon size={size} />;
    case "message":
      return <MessageIcon size={size} />;
    case "settings":
      return <SettingsIcon size={size} />;
    case "help":
      return <HelpIcon size={size} />;
    case "mic":
      return <MicIcon size={size} />;
  }
}

export function teacherBadge(key: TeacherBadgeKey | undefined): React.ReactNode {
  switch (key) {
    case "messages":
      return <MessagesBadge role="teacher" />;
    case "newWards":
      return <NewWardBadge />;
    case "pendingRecitations":
      return <PendingRecitationsBadge />;
    default:
      return undefined;
  }
}
