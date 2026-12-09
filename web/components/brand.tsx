import Link from "next/link";

/*
  شعار «أثر» (الاسم فقط، بلا سطر تعريفي — قرار المالك 2026-12-08). مسار الحروف منسوخ حرفياً من
  specs/004-ui-structure-identity/design/logo/athar-wordmark-navy.svg ويتلوّن بـ currentColor،
  فيتبع الفاتح/الداكن: onLight → text-foreground (الليل / يصير فاتحاً في الداكن)، onDark → أبيض.
*/
const WORDMARK_VIEWBOX = "-170 -756 1819 1057";
const WORDMARK_PATH =
  "M125 -56C118 75 -39 143 -110 165V183L70 241C124 241 158 120 166 -12C180 -4 198 0 218 0C236 0 248 -10 248 -31V-164H218C177 -164 158 -202 141 -246C138 -255 136 -262 133 -269H115L51 -161Z M448 -31V-164H243C222 -164 218 -147 218 -128V0H418C436 0 448 -10 448 -31Z M648 -31V-164H443C422 -164 418 -147 418 -128V0H618C636 0 648 -10 648 -31Z M848 -31V-164H643C622 -164 618 -147 618 -128V0H818C836 0 848 -10 848 -31Z M1048 -31V-164H843C822 -164 818 -147 818 -128V0H1018C1036 0 1048 -10 1048 -31Z M1248 -31V-164H1043C1022 -164 1018 -147 1018 -128V0H1218C1236 0 1248 -10 1248 -31Z M1370 -164H1249C1228 -164 1218 -153 1218 -133V0H1396V-234C1396 -279 1381 -316 1351 -348L1324 -378H1306L1280 -254ZM1255 -572 1198 -487 1281 -428 1318 -481 1392 -428 1450 -512 1366 -572 1330 -518ZM1296 -696 1239 -611 1322 -552 1380 -636Z M1497 0 1519 -55C1536 -95 1544 -135 1544 -178V-440H1525L1478 -356V0ZM1549 -604 1557 -605C1560 -632 1538 -660 1513 -660C1496 -660 1479 -647 1467 -614C1455 -581 1458 -553 1473 -535L1432 -500L1437 -490L1570 -523L1589 -576L1584 -583C1569 -574 1549 -567 1524 -567C1484 -567 1473 -588 1473 -598C1473 -608 1487 -615 1506 -615C1519 -615 1534 -612 1549 -604Z";

/** الشعار وحده (SVG مضمّن). الحجم من className (ارتفاع)، واللون من text-* */
export function AtharWordmark({ className = "h-9 w-auto", title }: { className?: string; title?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={WORDMARK_VIEWBOX}
      className={className}
      fill="currentColor"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      focusable="false"
    >
      <path d={WORDMARK_PATH} />
    </svg>
  );
}

/*
  tone="onDark" للأسطح الداكنة الثابتة (القائمة الجانبية، غلاف الدخول)، و"onLight" لما يتبع المظهر.
  سياق القسم (المعلم/إدارة الجامع...) سطر صغير تحت الشعار — اسم القسم لا شعار فرعي.
*/
export function BrandLockup({
  tone = "onDark",
  context,
  href = "/",
  className = "",
}: {
  tone?: "onDark" | "onLight";
  context?: string;
  href?: string;
  className?: string;
}) {
  const onDark = tone === "onDark";
  return (
    <div className={`flex items-center gap-2.5 ${className}`}>
      <div className="flex min-w-0 flex-col gap-1.5">
        <Link
          href={href}
          aria-label="أثر"
          className={`block rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring ${onDark ? "text-white" : "text-foreground"}`}
        >
          <AtharWordmark className="h-9 w-auto" />
        </Link>
        {context && (
          <p className={`truncate text-[11px] leading-normal ${onDark ? "text-white/60" : "text-muted-foreground"}`}>
            {context}
          </p>
        )}
      </div>
    </div>
  );
}
