"use client";

import { useEffect } from "react";
import { Building2, LayoutGrid, ReceiptText } from "lucide-react";
import { LogoMark } from "@/components/common/logo";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { LoginIllustration } from "@/features/auth/login-illustration";
import { useSettingsStore } from "@/store/settings-store";

const FEATURES = [
  { icon: ReceiptText, title: "Fast billing and KOTs", text: "Take orders and send them to the kitchen in seconds." },
  { icon: LayoutGrid, title: "Live table status", text: "See free, busy and reserved tables at a glance." },
  { icon: Building2, title: "All your branches", text: "One menu and one login for every outlet." },
];

/**
 * Layout of the pages people see before they log in (login, forgot password, reset
 * password): the green brand panel with the animated scene on tablets and desktops,
 * and a centred form column with the theme switch and, on phones, the logo.
 */
export function AuthShell({ children }: { children: React.ReactNode }) {
  const restaurant = useSettingsStore((s) => s.restaurant);

  useEffect(() => {
    // The restaurant name lives in local storage; load it like the app shell does.
    void useSettingsStore.persist.rehydrate();
  }, []);

  return (
    <main className="grid min-h-dvh bg-background md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] xl:grid-cols-2">
      {/* Brand panel: tablet and desktop only. */}
      <section aria-hidden className="relative hidden overflow-hidden bg-gradient-to-br from-emerald-800 via-emerald-900 to-slate-950 text-white md:flex md:flex-col md:justify-between md:p-10 lg:p-14">
        <div className="pointer-events-none absolute inset-0 opacity-[0.07]" style={{ backgroundImage: "radial-gradient(circle at 1px 1px, white 1px, transparent 0)", backgroundSize: "22px 22px" }} />
        <div className="pointer-events-none absolute -right-24 -top-24 size-80 rounded-full bg-emerald-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-16 size-96 rounded-full bg-teal-300/10 blur-3xl" />

        <div className="relative flex items-center gap-3">
          <LogoMark className="size-11 bg-white/15 shadow-none ring-1 ring-white/25 backdrop-blur" />
          <span className="text-lg font-semibold tracking-tight">{restaurant.name}</span>
        </div>

        <div className="relative max-w-lg py-6">
          <h2 className="lg-rise text-3xl font-semibold leading-tight tracking-tight lg:text-4xl">Everything your restaurant needs, in one place.</h2>
          <p className="lg-rise mt-3 text-base text-emerald-100/80" style={{ animationDelay: "80ms" }}>
            Orders, kitchen, tables and payments for your whole team.
          </p>

          <LoginIllustration className="lg-rise mt-6 max-h-[34vh]" />

          <ul className="mt-6 grid gap-4">
            {FEATURES.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="lg-rise flex gap-3" style={{ animationDelay: `${200 + i * 80}ms` }}>
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-white/10 ring-1 ring-white/15">
                  <Icon className="size-[18px] text-emerald-200" />
                </span>
                <div>
                  <p className="font-medium">{title}</p>
                  <p className="text-sm text-emerald-100/70">{text}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-emerald-100/60">
          © {new Date().getFullYear()} {restaurant.name}. Restaurant POS v0.1.0
        </p>
      </section>

      {/* Form panel. */}
      <section className="relative flex flex-col px-4 py-6 sm:px-8">
        <div className="flex justify-end">
          <ThemeToggle />
        </div>

        <div className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center py-8">
          {/* Logo header: phone only, the brand panel covers it on bigger screens. */}
          <div className="mb-8 flex items-center gap-3 md:hidden">
            <LogoMark className="size-11" />
            <span className="text-lg font-semibold tracking-tight">{restaurant.name}</span>
          </div>

          {children}
        </div>

        <p className="text-center text-xs text-muted-foreground md:hidden">Restaurant POS v0.1.0</p>
      </section>
    </main>
  );
}
