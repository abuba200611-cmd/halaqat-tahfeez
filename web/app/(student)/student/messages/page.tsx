import { Messenger } from "@/components/messaging/messenger";

export default function StudentMessagesPage() {
  return (
    <div className="space-y-5">
      <header>
        <h1 className="font-display text-[34px] font-bold leading-[1.4] pb-[0.3em]">الرسائل</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">محادثاتك مع معلّمك.</p>
      </header>
      <Messenger role="student" />
    </div>
  );
}
