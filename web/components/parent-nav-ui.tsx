import { ClipboardIcon, HelpIcon, HomeIcon, MailIcon, MenuIcon, MessageIcon, SettingsIcon, UsersIcon } from "@/components/icons";
import { MessagesBadge } from "@/components/messages-badge";
import type { ParentBadgeKey, ParentIconKey } from "@/lib/parent-nav";

/*
  ربط مفاتيح سجل تنقّل ولي الأمر (lib/parent-nav.ts، بلا React) بمكوّناتها: الأيقونات
  والشارات. يشاركه هيكل ولي الأمر وصفحة «المزيد» فلا يتكرّر الربط.
*/

export function parentIcon(key: ParentIconKey, size = 19): React.ReactNode {
  switch (key) {
    case "home":
      return <HomeIcon size={size} />;
    case "clipboard":
      return <ClipboardIcon size={size} />;
    case "message":
      return <MessageIcon size={size} />;
    case "menu":
      return <MenuIcon size={size} />;
    case "mail":
      return <MailIcon size={size} />;
    case "users":
      return <UsersIcon size={size} />;
    case "help":
      return <HelpIcon size={size} />;
    case "settings":
      return <SettingsIcon size={size} />;
  }
}

export function parentBadge(key?: ParentBadgeKey): React.ReactNode {
  switch (key) {
    case "messages":
      return <MessagesBadge role="parent" />;
    default:
      return undefined;
  }
}
