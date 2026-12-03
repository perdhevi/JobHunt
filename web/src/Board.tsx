import { useState } from "react";
import { useDraggable, useDroppable } from "@dnd-kit/core";
import { Application, daysSince, Doc, fmtDay, openedDay, region, Region, REGION_LABEL, skipLabel, shortDay, STAGES, today, TRACK_LABEL } from "./api";

// webLink returns the job link only if it's http(s). The server refuses other
// schemes, and this also covers records saved before it did: React 18 still
// renders a javascript: href.
export function webLink(url: string) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : "";
  } catch {
    return "";
  }
}

export function docName(docs: Doc[], id: string) {
  if (!id) return "";
  return docs.find((d) => d.id === id)?.name ?? "(deleted version)";
}

// How one column orders and narrows its cards. Saved per column.
type SortKey = "opened-new" | "opened-old" | "next" | "updated" | "company";
type RegionFilter = "all" | Region;
interface ColView {
  sort: SortKey;
  region: RegionFilter;
}

const DEFAULT_VIEW: ColView = { sort: "opened-new", region: "all" };

const SORTS: { key: SortKey; label: string }[] = [
  { key: "opened-new", label: "Newest post first" },
  { key: "opened-old", label: "Oldest post first" },
  { key: "next", label: "Next step due" },
  { key: "updated", label: "Recently updated" },
  { key: "company", label: "Company A–Z" },
];

const REGIONS: RegionFilter[] = ["all", "local", "abroad", "unknown"];

const VIEWS_KEY = "jh-colviews";

function loadViews(): Record<string, ColView> {
  try {
    const raw = JSON.parse(localStorage.getItem(VIEWS_KEY) || "{}");
    const out: Record<string, ColView> = {};
    for (const [k, v] of Object.entries(raw ?? {})) {
      const c = v as Partial<ColView>;
      out[k] = {
        sort: SORTS.some((x) => x.key === c.sort) ? (c.sort as SortKey) : DEFAULT_VIEW.sort,
        region: REGIONS.includes(c.region as RegionFilter) ? (c.region as RegionFilter) : DEFAULT_VIEW.region,
      };
    }
    return out;
  } catch {
    return {}; // storage blocked or garbled
  }
}

function saveViews(v: Record<string, ColView>) {
  try {
    localStorage.setItem(VIEWS_KEY, JSON.stringify(v));
  } catch {
    /* storage may be blocked */
  }
}

// Lanes the user folded away, by stage id. Saved across visits.
const HIDDEN_KEY = "jh-hidden-lanes";

function loadHidden(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(HIDDEN_KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function saveHidden(v: string[]) {
  try {
    localStorage.setItem(HIDDEN_KEY, JSON.stringify(v));
  } catch {
    /* storage may be blocked */
  }
}

// Cards folded down to company, role and applied date, by id. Saved across visits.
const COLLAPSED_KEY = "jh-collapsed-cards";

function loadCollapsed(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(COLLAPSED_KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

// isCollapsed lets the drag overlay draw a card the way it sits on the board.
export const isCollapsed = (id: string) => loadCollapsed().includes(id);

function sorter(key: SortKey) {
  const opened = (x: Application, y: Application) => openedDay(x).localeCompare(openedDay(y)) || x.createdAt - y.createdAt;
  switch (key) {
    case "opened-old":
      return opened;
    case "next":
      return (x: Application, y: Application) => (x.nextDate || "9999").localeCompare(y.nextDate || "9999") || y.updatedAt - x.updatedAt;
    case "updated":
      return (x: Application, y: Application) => y.updatedAt - x.updatedAt;
    case "company":
      return (x: Application, y: Application) => x.company.localeCompare(y.company, undefined, { sensitivity: "base" }) || x.role.localeCompare(y.role);
    default:
      return (x: Application, y: Application) => opened(y, x);
  }
}

export function Board({ apps, docs, onOpen, showSkipped }: { apps: Application[]; docs: Doc[]; onOpen: (id: string) => void; showSkipped: boolean }) {
  const stages = STAGES.filter((s) => showSkipped || s.id !== "skipped");
  const [views, setViews] = useState(loadViews);
  const setView = (id: string, v: ColView) => {
    const next = { ...views, [id]: v };
    setViews(next);
    saveViews(next);
  };
  const [hidden, setHidden] = useState(loadHidden);
  const toggleLane = (id: string) => {
    const next = hidden.includes(id) ? hidden.filter((x) => x !== id) : [...hidden, id];
    setHidden(next);
    saveHidden(next);
  };
  const folded = (id: string) => hidden.includes(id);
  const [collapsed, setCollapsed] = useState(loadCollapsed);
  const toggleCard = (id: string) => {
    const next = collapsed.includes(id) ? collapsed.filter((x) => x !== id) : [...collapsed, id];
    setCollapsed(next);
    try {
      localStorage.setItem(COLLAPSED_KEY, JSON.stringify(next));
    } catch {
      /* storage may be blocked */
    }
  };
  const open = stages.filter((s) => !folded(s.id)).length;
  return (
    <div className="board-scroll">
      <div
        className="board"
        style={{
          gridTemplateColumns: stages.map((s) => (folded(s.id) ? "40px" : "minmax(220px, 1fr)")).join(" "),
          minWidth: open * 232 + (stages.length - open) * 52,
        }}
      >
        {stages.map((s) => {
          const view = views[s.id] ?? DEFAULT_VIEW;
          const all = apps.filter((a) => a.stage === s.id);
          const items = all.filter((a) => view.region === "all" || region(a.location) === view.region).sort(sorter(view.sort));
          return (
            <Column key={s.id} id={s.id} name={s.name} shown={items.length} total={all.length} view={view} onView={(v) => setView(s.id, v)} folded={folded(s.id)} onFold={() => toggleLane(s.id)}>
              {items.length ? (
                items.map((a) => <Card key={a.id} a={a} docs={docs} onOpen={onOpen} collapsed={collapsed.includes(a.id)} onCollapse={() => toggleCard(a.id)} />)
              ) : (
                <div className="empty">{all.length ? "No cards match this filter" : "Nothing here"}</div>
              )}
            </Column>
          );
        })}
      </div>
    </div>
  );
}

function Column({ id, name, shown, total, view, onView, folded, onFold, children }: { id: string; name: string; shown: number; total: number; view: ColView; onView: (v: ColView) => void; folded: boolean; onFold: () => void; children: React.ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id });
  const [open, setOpen] = useState(false);
  const custom = view.sort !== DEFAULT_VIEW.sort || view.region !== DEFAULT_VIEW.region;
  const ctlId = `colctl-${id}`;
  if (folded) {
    // Still a drop target, so a card can be dragged onto a folded lane.
    return (
      <div ref={setNodeRef} className={"col folded" + (isOver ? " over" : "")}>
        <button type="button" className="col-unfold" title={`Show ${name}`} aria-label={`Show ${name} lane (${total} cards)`} onClick={onFold}>
          <span className="n">{total}</span>
          <b>{name}</b>
        </button>
      </div>
    );
  }
  return (
    <div ref={setNodeRef} className={"col" + (isOver ? " over" : "")}>
      <div className="col-h">
        <b>{name}</b>
        <span className="col-hr">
          <span className="n">{shown === total ? total : `${shown}/${total}`}</span>
          <button
            type="button"
            className={"colbtn" + (custom ? " on" : "")}
            aria-expanded={open}
            aria-controls={ctlId}
            title={`Sort and filter ${name}`}
            aria-label={`Sort and filter ${name}`}
            onClick={() => setOpen((o) => !o)}
          >
            ⇅
          </button>
          <button type="button" className="colbtn" title={`Hide ${name}`} aria-label={`Hide ${name} lane`} onClick={onFold}>
            ‹
          </button>
        </span>
      </div>
      {open && (
        <div className="colctl" id={ctlId}>
          <label>
            <span>Sort</span>
            <select value={view.sort} onChange={(e) => onView({ ...view, sort: e.target.value as SortKey })}>
              {SORTS.map((o) => <option key={o.key} value={o.key}>{o.label}</option>)}
            </select>
          </label>
          <label>
            <span>Show</span>
            <select value={view.region} onChange={(e) => onView({ ...view, region: e.target.value as RegionFilter })}>
              {REGIONS.map((r) => <option key={r} value={r}>{r === "all" ? "All locations" : REGION_LABEL[r]}</option>)}
            </select>
          </label>
          {custom && <button type="button" className="linkbtn" onClick={() => onView(DEFAULT_VIEW)}>Reset</button>}
        </div>
      )}
      {children}
    </div>
  );
}

function Card({ a, docs, onOpen, collapsed, onCollapse }: { a: Application; docs: Doc[]; onOpen: (id: string) => void; collapsed: boolean; onCollapse: () => void }) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: a.id });
  return (
    <div
      ref={setNodeRef}
      className={"card reg-" + region(a.location) + (a.stage === "dormant" ? " quiet" : "") + (collapsed ? " small" : "") + (isDragging ? " dragging" : "")}
      onClick={() => onOpen(a.id)}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onOpen(a.id);
        }
      }}
      {...listeners}
      {...attributes}
      role="button"
    >
      <CardBody a={a} docs={docs} collapsed={collapsed} onCollapse={onCollapse} />
    </div>
  );
}

export function CardBody({ a, docs, collapsed = false, onCollapse }: { a: Application; docs: Doc[]; collapsed?: boolean; onCollapse?: () => void }) {
  const late = !!a.nextDate && a.nextDate <= today() && a.stage !== "closed" && a.stage !== "dormant";
  const d = daysSince(a.applied);
  const letter = docName(docs, a.letterId);
  const resume = docName(docs, a.resumeId);
  const link = webLink(a.url);
  const reg = region(a.location);
  const status = a.stage === "skipped" ? "Skipped " + shortDay(a.skipped) : a.applied ? "Applied " + shortDay(a.applied) : a.posted ? "Posted " + shortDay(a.posted) : "Not applied yet";
  const age = d != null && a.stage !== "closed" && a.stage !== "skipped" ? d + "d" : "";
  const fold = onCollapse && (
    <button
      type="button"
      className="card-fold"
      title={collapsed ? "Show details" : "Show less"}
      aria-label={(collapsed ? "Show details for " : "Show less for ") + a.company}
      aria-expanded={!collapsed}
      onClick={(e) => {
        e.stopPropagation();
        onCollapse();
      }}
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      {collapsed ? "▸" : "▾"}
    </button>
  );
  if (collapsed) {
    return (
      <>
        <div className="card-h">
          <div className="card-t">
            <div className="co">{a.company}</div>
            <div className="ro clamp2" title={a.role}>{a.role}</div>
          </div>
          {fold}
        </div>
        <div className="meta">
          <span>{status}</span>
          <span>{age}</span>
        </div>
      </>
    );
  }
  return (
    <>
      <div className="card-h">
        <div className="card-t">
          <div className="co">{a.company}</div>
          <div className="ro clamp2" title={a.role}>{a.role}</div>
        </div>
        {link && (
          <a
            className="post-link"
            href={link}
            target="_blank"
            rel="noopener noreferrer"
            title="Open job post"
            aria-label={`Open job post for ${a.company}`}
            onClick={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
          >
            ↗
          </a>
        )}
        {fold}
      </div>
      <div className="chips">
        {a.location && (
          <span className={"chip loc " + reg} title={`${REGION_LABEL[reg]}: ${a.location}`}>
            {reg === "local" ? "📍" : "🌐"} {a.location}
          </span>
        )}
        <span className={"chip " + (a.track === "fulltime" ? "ft" : a.track === "freelance" ? "fl" : "up")}>{TRACK_LABEL[a.track]}</span>
        {a.source && <span className="chip" title={a.source}>{a.source}</span>}
        {a.outcome && <span className={"chip " + (a.outcome === "Accepted" ? "ft" : "bad")}>{a.outcome}</span>}
        {a.stage === "skipped" && <span className="chip bad">{skipLabel(a.skipReason)}</span>}
        {a.due && !late && <span className="chip warn">Follow up</span>}
        {(a.letterId || a.coverFile || a.letterText) && (
          <span className="chip lt" title={a.coverFile ? `Cover letter sent: ${a.coverFile.name}` : "Cover letter sent"}>
            ✉ {letter || "Cover letter"}{a.coverFile ? " · 📎" : ""}{a.letterText ? " · tailored" : ""}
          </span>
        )}
        {(a.resumeId || a.resumeFile) && (
          <span className="chip lt" title={a.resumeFile ? `Resume sent: ${a.resumeFile.name}` : "Resume sent"}>
            📄 {resume || "Resume"}{a.resumeFile ? " · 📎" : ""}
          </span>
        )}
      </div>
      {a.stage === "skipped" && a.skipNote && <div className="skipnote clamp" title={a.skipNote}>{a.skipNote}</div>}
      <div className="meta">
        <span>{status}</span>
        <span>{age}</span>
      </div>
      <div className="ref">
        <span>+{a.ref}</span>
        <span title={(a.posted ? "Posted " : "Added ") + fmtDay(openedDay(a))}>
          {a.posted ? "posted" : "added"} {shortDay(openedDay(a))}
        </span>
      </div>
      {(a.nextStep || a.nextDate) && (
        <div className={"next clamp" + (late ? " late" : "")} title={a.nextStep || undefined}>
          {a.nextStep || "Next step"}
          {a.nextDate && <> · <span className="d">{shortDay(a.nextDate)}</span></>}
        </div>
      )}
      {a.comp && <div className="comp clamp" title={a.comp}>{a.comp}</div>}
    </>
  );
}
