'use client';

import { useEffect, useMemo } from 'react';
import Link from 'next/link';
import { KanbanChecklistItem, KanbanHorizon } from '@/lib/kanban-api';
import { Project } from '@/lib/projects-api';
import { useAuthStore } from '@/stores/auth-store';
import { KanbanGroupBy, useKanbanStore } from '@/stores/kanban-store';
import { useProjectsStore } from '@/stores/projects-store';
import { KanbanItemCard } from '@/components/kanban/KanbanItemCard';

interface KanbanColumn {
  key: string;
  title: string;
  accentColor: string;
  items: KanbanChecklistItem[];
}

const NAV_LINKS = [
  { href: '/calendar', label: 'Calendar' },
  { href: '/kanban', label: 'Kanban' },
  { href: '/review', label: 'Review' },
  { href: '/projects', label: 'Projects' },
] as const;

const HORIZON_OPTIONS: { value: KanbanHorizon; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'week', label: 'This Week' },
  { value: 'month', label: 'Next 30 Days' },
];

const GROUP_OPTIONS: { value: KanbanGroupBy; label: string }[] = [
  { value: 'status', label: 'Group by Status' },
  { value: 'project', label: 'Group by Project' },
];

export function KanbanBoard() {
  const {
    items,
    groupBy,
    projectFilter,
    horizon,
    isLoading,
    error,
    pendingItemIds,
    fetchKanbanItems,
    setGroupBy,
    setProjectFilter,
    setHorizon,
    toggleItem,
  } = useKanbanStore();

  const { projects, fetchProjects } = useProjectsStore();
  const userId = useAuthStore((s) => s.user?.id);

  useEffect(() => {
    void fetchProjects(userId);
  }, [fetchProjects, userId]);

  useEffect(() => {
    void fetchKanbanItems();
  }, [fetchKanbanItems, horizon]);

  const projectById = useMemo(() => {
    const map = new Map<string, Project>();
    for (const project of projects) {
      map.set(project.id, project);
    }
    return map;
  }, [projects]);

  const filteredItems = useMemo(() => {
    if (projectFilter === 'ALL') {
      return items;
    }
    return items.filter((item) => item.projectId === projectFilter);
  }, [items, projectFilter]);

  const columns = useMemo<KanbanColumn[]>(() => {
    if (groupBy === 'status') {
      return [
        {
          key: 'todo',
          title: 'To Do',
          accentColor: '#FFD4B8',
          items: filteredItems.filter((item) => !item.done),
        },
        {
          key: 'done',
          title: 'Done',
          accentColor: '#4ADE80',
          items: filteredItems.filter((item) => item.done),
        },
      ];
    }

    const itemsByProject = new Map<string, KanbanChecklistItem[]>();
    const unassignedItems: KanbanChecklistItem[] = [];

    for (const item of filteredItems) {
      if (item.projectId === null) {
        unassignedItems.push(item);
      } else {
        const list = itemsByProject.get(item.projectId) ?? [];
        list.push(item);
        itemsByProject.set(item.projectId, list);
      }
    }

    const result: KanbanColumn[] = [];
    const seenProjectIds = new Set<string>();

    if (projectFilter !== 'ALL') {
      const selectedProject = projectById.get(projectFilter);
      result.push({
        key: projectFilter,
        title: selectedProject?.name ?? 'Selected Project',
        accentColor: selectedProject?.color ?? '#C4B5DE',
        items: itemsByProject.get(projectFilter) ?? [],
      });
      return result;
    }

    for (const project of projects) {
      const projectItems = itemsByProject.get(project.id) ?? [];
      if (project.status === 'ACTIVE' || projectItems.length > 0) {
        seenProjectIds.add(project.id);
        result.push({
          key: project.id,
          title: project.name,
          accentColor: project.color,
          items: projectItems,
        });
      }
    }

    for (const [projectId, projectItems] of itemsByProject.entries()) {
      if (!seenProjectIds.has(projectId)) {
        result.push({
          key: projectId,
          title: 'Other Project',
          accentColor: '#C4B5DE',
          items: projectItems,
        });
      }
    }

    if (unassignedItems.length > 0) {
      result.push({
        key: 'unassigned',
        title: 'Unassigned',
        accentColor: '#C4B5DE',
        items: unassignedItems,
      });
    }

    return result;
  }, [filteredItems, groupBy, projectById, projectFilter, projects]);

  const gridClassName =
    groupBy === 'status'
      ? 'grid gap-6 md:grid-cols-2'
      : 'grid gap-6 md:grid-cols-2 xl:grid-cols-3';

  return (
    <main className="min-h-screen bg-brand-light text-ink">
      <div className="px-4 pt-4 sm:px-6">
        <header className="mx-auto w-full max-w-[1200px] rounded-2xl border-2 border-brand-dark bg-white shadow-nb-md">
          <div className="flex flex-wrap items-center justify-between gap-4 px-6 py-4">
            <Link
              href="/"
              className="font-display text-title font-bold uppercase tracking-tight text-ink focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-violet"
            >
              Kairos
            </Link>
            <nav aria-label="Primary" className="flex flex-wrap items-center gap-2">
              {NAV_LINKS.map((link) => {
                const isActive = link.href === '/kanban';
                return (
                  <Link
                    key={link.href}
                    href={link.href}
                    aria-current={isActive ? 'page' : undefined}
                    className={
                      isActive
                        ? 'rounded-xl border-2 border-brand-dark bg-brand-peach px-3.5 py-2 text-sm font-bold text-ink shadow-nb-sm focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-violet'
                        : 'rounded-xl border-2 border-transparent px-3.5 py-2 text-sm font-semibold text-ink transition-colors hover:border-brand-dark hover:bg-brand-light focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-violet'
                    }
                  >
                    {link.label}
                  </Link>
                );
              })}
            </nav>
          </div>
        </header>
      </div>

      <div className="mx-auto w-full max-w-[1200px] px-4 py-8 sm:px-6 md:py-10">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-headline text-ink">Kanban Board</h1>
            <p className="mt-1 text-body text-ink-secondary">
              Aggregated checklist items across your scheduled time blocks.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void fetchKanbanItems()}
            disabled={isLoading}
            className="btn-nb-secondary min-h-[44px] px-4 py-2 text-sm"
          >
            {isLoading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        <section
          aria-label="Board controls"
          className="nb-card mb-8 flex flex-wrap items-center justify-between gap-4 p-4"
        >
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Group items">
            {GROUP_OPTIONS.map((option) => {
              const active = groupBy === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setGroupBy(option.value)}
                  className={
                    active
                      ? 'min-h-[44px] rounded-xl border-2 border-brand-dark bg-brand-violet px-4 py-2 text-sm font-bold text-ink shadow-nb-sm transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-violet'
                      : 'min-h-[44px] rounded-xl border-2 border-brand-dark bg-white px-4 py-2 text-sm font-semibold text-ink transition-all hover:bg-brand-light focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-violet'
                  }
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Horizon">
              {HORIZON_OPTIONS.map((option) => {
                const active = horizon === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setHorizon(option.value)}
                    className={
                      active
                        ? 'min-h-[44px] rounded-xl border-2 border-brand-dark bg-brand-peach px-3.5 py-2 text-sm font-bold text-ink shadow-nb-sm transition-all focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-violet'
                        : 'min-h-[44px] rounded-xl border-2 border-brand-dark bg-white px-3.5 py-2 text-sm font-semibold text-ink transition-all hover:bg-brand-light focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-violet'
                    }
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <div className="min-w-[190px]">
              <select
                aria-label="Filter by project"
                value={projectFilter}
                onChange={(event) => setProjectFilter(event.target.value)}
                className="input-nb min-h-[44px] text-sm font-semibold"
              >
                <option value="ALL">All projects</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {isLoading ? (
          <div role="status" className="nb-card p-8 text-center text-body text-ink-secondary">
            Loading Kanban board...
          </div>
        ) : error && items.length === 0 ? (
          <div
            role="alert"
            className="nb-card border-danger bg-danger-subtle p-6 text-body text-danger"
          >
            <p className="font-semibold">{error}</p>
            <button
              type="button"
              onClick={() => void fetchKanbanItems()}
              className="btn-nb-secondary mt-4 min-h-[44px]"
            >
              Retry
            </button>
          </div>
        ) : (
          <>
            {error ? (
              <div
                role="alert"
                className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border-2 border-brand-dark bg-danger-subtle p-4 text-danger shadow-nb-sm"
              >
                <p className="text-sm font-semibold">{error}</p>
                <button
                  type="button"
                  onClick={() => void fetchKanbanItems()}
                  className="btn-nb-secondary min-h-[40px] px-3 py-1.5 text-xs"
                >
                  Retry
                </button>
              </div>
            ) : null}

            {filteredItems.length === 0 ? (
              <div className="nb-card p-8 text-center">
                <h2 className="font-display text-title text-ink">No checklist items found</h2>
                <p className="mt-2 text-body text-ink-secondary">
                  No checklist items match the selected horizon and project filter.
                </p>
              </div>
            ) : (
              <div className={gridClassName}>
                {columns.map((column) => (
                  <section
                    key={column.key}
                    aria-label={`${column.title} column`}
                    className="nb-card flex flex-col gap-4 p-5"
                    style={{ borderTopWidth: '6px', borderTopColor: column.accentColor }}
                  >
                    <header className="flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          aria-hidden="true"
                          className="h-3 w-3 shrink-0 rounded-pill border border-brand-dark"
                          style={{ backgroundColor: column.accentColor }}
                        />
                        <h2 className="truncate font-display text-title text-ink">
                          {column.title}
                        </h2>
                      </div>
                      <span
                        className="status-badge neutral font-mono tabular-nums"
                        aria-label={`${column.items.length} items`}
                      >
                        {column.items.length}
                      </span>
                    </header>

                    {column.items.length === 0 ? (
                      <p className="rounded-xl border-2 border-dashed border-border-strong bg-brand-light p-4 text-center text-sm text-ink-secondary">
                        No items in this column.
                      </p>
                    ) : (
                      <div className="flex flex-col gap-3">
                        {column.items.map((item) => (
                          <KanbanItemCard
                            key={`${item.timeBlockId}-${item.id}`}
                            item={item}
                            project={item.projectId ? projectById.get(item.projectId) ?? null : null}
                            isPending={Boolean(pendingItemIds[item.id])}
                            onToggle={toggleItem}
                          />
                        ))}
                      </div>
                    )}
                  </section>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
