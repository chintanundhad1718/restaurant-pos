"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronsLeft, ChevronsRight } from "lucide-react";
import { navGroups, settingsNavItem, type NavItem } from "@/config/navigation";
import { usePermission } from "@/hooks/use-permission";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

function isActive(pathname: string, href: string) {
  return pathname === href || pathname.startsWith(`${href}/`);
}

function NavLink({
  item,
  collapsed,
  onNavigate,
}: {
  item: NavItem;
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const active = isActive(pathname, item.href);
  const Icon = item.icon;

  const link = (
    <Link
      href={item.href}
      onClick={onNavigate}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group/nav relative flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-medium outline-none transition-colors",
        "text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
        "focus-visible:ring-2 focus-visible:ring-sidebar-ring",
        active && "bg-sidebar-accent text-sidebar-accent-foreground",
        collapsed && "justify-center px-0",
      )}
    >
      {active && (
        <span
          aria-hidden
          className="absolute inset-y-2 left-0 w-[3px] rounded-r-full bg-sidebar-primary"
        />
      )}
      <Icon
        className={cn(
          "size-[18px] shrink-0 transition-colors",
          active ? "text-sidebar-primary" : "text-sidebar-muted group-hover/nav:text-sidebar-accent-foreground",
        )}
      />
      {!collapsed && <span className="truncate">{item.title}</span>}
      {!collapsed && item.shortcut && (
        <span className="ml-auto hidden text-[11px] font-normal text-sidebar-muted opacity-0 transition-opacity group-hover/nav:opacity-100 lg:inline">
          Alt+{item.shortcut}
        </span>
      )}
    </Link>
  );

  if (!collapsed) return link;

  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={10}>
        {item.title}
        {item.shortcut && <span className="opacity-60">Alt+{item.shortcut}</span>}
      </TooltipContent>
    </Tooltip>
  );
}

interface SidebarNavProps {
  collapsed?: boolean;
  onNavigate?: () => void;
  onToggleCollapse?: () => void;
}

/** Navigation list used by both the desktop sidebar and the mobile drawer. */
export function SidebarNav({ collapsed = false, onNavigate, onToggleCollapse }: SidebarNavProps) {
  const { canOpen } = usePermission();
  // Screens the staff member cannot open are left out, and so are groups with nothing left.
  const groups = navGroups
    .map((group) => ({ ...group, items: group.items.filter(canOpen) }))
    .filter((group) => group.items.length > 0);

  return (
    <div className="flex h-full flex-col">
      <nav aria-label="Main" className="scrollbar-thin flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {groups.map((group) => (
          <div key={group.label}>
            {collapsed ? (
              <div aria-hidden className="mx-auto mb-2 h-px w-6 bg-sidebar-border" />
            ) : (
              <p className="mb-1.5 px-3 text-[11px] font-semibold tracking-wider text-sidebar-muted uppercase">
                {group.label}
              </p>
            )}
            <ul className="space-y-0.5">
              {group.items.map((item) => (
                <li key={item.href}>
                  <NavLink item={item} collapsed={collapsed} onNavigate={onNavigate} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="space-y-0.5 border-t border-sidebar-border px-3 py-3">
        {canOpen(settingsNavItem) && <NavLink item={settingsNavItem} collapsed={collapsed} onNavigate={onNavigate} />}
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={cn(
              "flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm text-sidebar-muted transition-colors",
              "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none",
              collapsed && "justify-center px-0",
            )}
          >
            {collapsed ? (
              <ChevronsRight className="size-[18px]" />
            ) : (
              <>
                <ChevronsLeft className="size-[18px]" />
                <span>Collapse</span>
                <span className="ml-auto text-[11px]">Ctrl+B</span>
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
}
