"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { supabaseBrowser } from "@/lib/supabase/client";

type Task = { id: string; label: string; completed_at: string | null };

export default function Tasks({ tasks }: { tasks: Task[] }) {
  const [pending, setPending] = useState<Record<string, boolean>>({});
  const router = useRouter();
  const supabase = supabaseBrowser();

  async function toggle(t: Task) {
    const done = !t.completed_at;
    setPending((p) => ({ ...p, [t.id]: done }));
    await supabase.from("tasks")
      .update({ completed_at: done ? new Date().toISOString() : null })
      .eq("id", t.id);
    router.refresh();
  }

  return (
    <>
      <h2>To do</h2>
      <ul className="tasks">
        {tasks.map((t) => {
          const checked = pending[t.id] ?? !!t.completed_at;
          return (
            <li key={t.id} className={checked ? "checked" : ""}>
              <input type="checkbox" id={t.id} checked={checked} onChange={() => toggle(t)} />
              <label htmlFor={t.id}>{t.label}</label>
            </li>
          );
        })}
      </ul>
    </>
  );
}
