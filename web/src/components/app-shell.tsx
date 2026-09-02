"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  FileSearchIcon,
  FolderOpenIcon,
  LayoutGridIcon,
  MessageSquareIcon,
  ScanSearchIcon,
} from "lucide-react";

import { CollectionProvider, useCollection } from "@/components/collection-provider";
import { TesseraMark } from "@/components/tessera-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarRail,
  SidebarSeparator,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { TooltipProvider } from "@/components/ui/tooltip";
import { getHealth } from "@/lib/api";
import type { HealthResponse } from "@/lib/types";
import { cn } from "@/lib/utils";

const NAV = [
  { title: "Ask", href: "/", icon: MessageSquareIcon, description: "Grounded answers" },
  { title: "Search", href: "/search", icon: ScanSearchIcon, description: "Hybrid retrieval" },
  { title: "Library", href: "/library", icon: FolderOpenIcon, description: "Ingest documents" },
  { title: "Inspect", href: "/inspect", icon: FileSearchIcon, description: "Layout viewer" },
  { title: "System", href: "/system", icon: LayoutGridIcon, description: "Health and backends" },
] as const;

const PAGE_COPY: Record<string, { title: string; description: string }> = {
  "/": { title: "Ask", description: "Answers grounded in your parsed documents." },
  "/search": { title: "Search", description: "Inspect hybrid retrieval and reranked chunks." },
  "/library": { title: "Library", description: "Ingest PDFs into Qdrant collections." },
  "/inspect": { title: "Inspect", description: "Visualize layout, reading order, and Markdown." },
  "/system": { title: "System", description: "Backends, models, and service health." },
};

function CollectionSelect() {
  const { collections, collection, setCollection, loading } = useCollection();
  const items = React.useMemo(
    () =>
      collections.length
        ? collections.map((name) => ({ label: name, value: name }))
        : [{ label: collection, value: collection }],
    [collections, collection]
  );

  return (
    <Select
      items={items}
      value={collection}
      onValueChange={(value) => {
        if (typeof value === "string") setCollection(value);
      }}
      disabled={loading || items.length === 0}
    >
      <SelectTrigger className="w-full" size="sm" aria-label="Active collection">
        <SelectValue />
      </SelectTrigger>
      <SelectContent alignItemWithTrigger={false}>
        <SelectGroup>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  );
}

function HealthPill() {
  const [health, setHealth] = React.useState<HealthResponse | null>(null);

  React.useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const next = await getHealth();
        if (!cancelled) setHealth(next);
      } catch {
        if (!cancelled) {
          setHealth({
            status: "offline",
            qdrant: "unreachable",
            openai: "unreachable",
            reranker_backend: "—",
            llm_provider: null,
            llm_model: null,
            parser_backend: null,
            embedding_provider: null,
            embedding_model: null,
            collection: null,
          });
        }
      }
    };
    void load();
    const id = window.setInterval(() => void load(), 30000);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, []);

  const ok = health?.status === "ok";
  const label = health?.status ?? "checking";

  return (
    <Badge variant={ok ? "secondary" : "destructive"} className="capitalize">
      <span
        className={cn(
          "size-1.5 rounded-full",
          ok ? "bg-primary" : "bg-destructive"
        )}
        aria-hidden="true"
      />
      {label}
    </Badge>
  );
}

function AppSidebar() {
  const pathname = usePathname();

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex items-center gap-2 px-1 py-1">
          <TesseraMark className="size-8 shrink-0" />
          <div className="flex min-w-0 flex-col group-data-[collapsible=icon]:hidden">
            <span className="font-heading text-sm font-semibold tracking-tight">Tessera</span>
            <span className="truncate text-xs text-muted-foreground">Document intelligence</span>
          </div>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Workspace</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {NAV.map((item) => (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton
                    render={<Link href={item.href} />}
                    isActive={pathname === item.href}
                    tooltip={item.title}
                  >
                    <item.icon />
                    <span>{item.title}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        <SidebarSeparator />
        <SidebarGroup className="group-data-[collapsible=icon]:hidden">
          <SidebarGroupLabel>Collection</SidebarGroupLabel>
          <SidebarGroupContent>
            <CollectionSelect />
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <div className="flex items-center justify-between gap-2 px-1 group-data-[collapsible=icon]:justify-center">
          <HealthPill />
          <div className="group-data-[collapsible=icon]:hidden">
            <ThemeToggle />
          </div>
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const copy = PAGE_COPY[pathname] ?? PAGE_COPY["/"];

  return (
    <TooltipProvider delay={200}>
      <CollectionProvider>
        <SidebarProvider className="h-svh overflow-hidden">
          <AppSidebar />
          <SidebarInset className="min-h-0 min-w-0 overflow-hidden">
            <header className="sticky top-0 z-20 flex h-(--header-height) shrink-0 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur-md">
              <SidebarTrigger />
              <div className="min-w-0">
                <h1 className="font-heading text-sm font-semibold tracking-tight">{copy.title}</h1>
                <p className="truncate text-xs text-muted-foreground">{copy.description}</p>
              </div>
            </header>
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-y-contain">
              {children}
            </div>
          </SidebarInset>
        </SidebarProvider>
      </CollectionProvider>
    </TooltipProvider>
  );
}
