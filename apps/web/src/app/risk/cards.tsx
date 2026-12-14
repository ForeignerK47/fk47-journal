import { useState, useEffect, type ReactNode } from "react";
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  useSensors,
  useSensor,
  closestCenter,
} from "@dnd-kit/core";
import {
  SortableContext,
  useSortable,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  arrayMove,
} from "@dnd-kit/sortable";
import { GripVertical } from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

const names = {
  summary: "Account overview",
  today: "Today",
  positions: "Open positions",
  rules: "Account rules",
};
type Key = keyof typeof names;
const keys = Object.keys(names) as Key[];
function Panel({ id, children }: { id: Key; children: ReactNode }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id });
  return (
    <section
      aria-label={names[id]}
      ref={setNodeRef}
      style={{
        position: "relative",
        transform: transform ? `translate3d(0,${transform.y}px,0)` : undefined,
        transition,
        zIndex: isDragging ? 5 : undefined,
      }}
    >
      <Card className="relative overflow-hidden">
        <Button
          ref={setActivatorNodeRef}
          type="button"
          size="icon"
          variant="ghost"
          {...attributes}
          {...listeners}
          aria-label={"Rearrange " + names[id]}
          className="grip absolute left-1.5 top-3 z-[1] h-6 w-5 touch-none cursor-grab text-muted-foreground/60 hover:text-foreground active:cursor-grabbing"
        >
          <GripVertical className="h-3.5 w-3.5" />
        </Button>
        {children}
      </Card>
    </section>
  );
}
export function Cards({ account, items }: { account: string; items: Record<Key, ReactNode> }) {
  const storage = "journal.risk.layout." + account;
  const [order, set] = useState(keys);
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storage) ?? "null");
      if (
        Array.isArray(saved) &&
        saved.length === keys.length &&
        keys.every((k) => saved.includes(k))
      )
        set(saved);
    } catch {
      /* Use default layout when storage is unavailable. */
    }
  }, [storage]);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={({ active, over }) => {
        if (!over || over.id === active.id) return;
        const next = arrayMove(
          order,
          order.indexOf(active.id as Key),
          order.indexOf(over.id as Key),
        );
        set(next);
        try {
          localStorage.setItem(storage, JSON.stringify(next));
        } catch {
          /* Session-only layout. */
        }
      }}
    >
      <SortableContext items={order} strategy={verticalListSortingStrategy}>
        {order.map((k) => (
          <Panel key={k} id={k}>
            {items[k]}
          </Panel>
        ))}
      </SortableContext>
    </DndContext>
  );
}
