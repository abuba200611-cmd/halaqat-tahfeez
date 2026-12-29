import { describe, expect, it } from "vitest";
import { teacherJoinRoleLabel } from "@/components/teacher-auth";
import { teacherColleagueInviteHint } from "@/components/invite-links-section";
import SignupPage from "@/app/signup/page";

describe("نصوص دعوة المعلّم مستقلة مقابل جامع", () => {
  it("teacherJoinRoleLabel", () => {
    expect(teacherJoinRoleLabel(true)).toBe("معلّم");
    expect(teacherJoinRoleLabel(false)).toBe("معلّم مساعد");
  });

  it("teacherColleagueInviteHint — مستقلة بلا «مطابقة لك»", () => {
    const scoped = teacherColleagueInviteHint(true);
    expect(scoped).toContain("ينضم كمعلّم");
    expect(scoped).toContain("فريق الحلقة");
    expect(scoped).not.toContain("مطابقة لك");

    const mosque = teacherColleagueInviteHint(false);
    expect(mosque).toContain("معلّم مساعد");
    expect(mosque).not.toContain("مطابقة لك");
    expect(mosque).toContain("بيانات دخول الطلاب لك وحدك");
  });
});

describe("hydration على /signup?join=", () => {
  it("signup يمرّر join من searchParams كـ initialJoinCode (نفس قيمة السيرفر والعميل في أول رسم)", async () => {
    const withJoin = await SignupPage({ searchParams: Promise.resolve({ join: "  deadbeef01  " }) });
    const empty = await SignupPage({ searchParams: Promise.resolve({}) });
    expect(withJoin.props.initialJoinCode).toBe("deadbeef01");
    expect(empty.props.initialJoinCode).toBe("");
  });
});