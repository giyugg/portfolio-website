import { useMemo, useState } from "react";
import { Plus, Search, UserPlus, X } from "lucide-react";
import type { PersonWithCount } from "@lib/blog-queries";

interface PeopleTaggerProps {
  allPeople: PersonWithCount[];
  selectedIds: string[];
  onChangeSelected: (nextIds: string[]) => void;
  onPersonCreated: (person: PersonWithCount) => void;
}

export default function PeopleTagger({
  allPeople,
  selectedIds,
  onChangeSelected,
  onPersonCreated,
}: PeopleTaggerProps) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedPeople = useMemo(
    () => allPeople.filter((p) => selectedSet.has(p.id)),
    [allPeople, selectedSet],
  );

  const trimmedQuery = query.trim();
  const filteredPeople = useMemo(() => {
    const q = trimmedQuery.toLowerCase();
    return allPeople.filter((p) => {
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.handle && p.handle.toLowerCase().includes(q)) ||
        (p.note && p.note.toLowerCase().includes(q))
      );
    });
  }, [allPeople, trimmedQuery]);

  const exactMatchExists = useMemo(
    () => allPeople.some((p) => p.name.toLowerCase() === trimmedQuery.toLowerCase()),
    [allPeople, trimmedQuery],
  );

  const togglePerson = (id: string) => {
    if (selectedSet.has(id)) {
      onChangeSelected(selectedIds.filter((x) => x !== id));
    } else {
      onChangeSelected([...selectedIds, id]);
    }
  };

  const handleQuickCreate = async () => {
    if (!trimmedQuery || creating) return;
    setCreating(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/people", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmedQuery }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to create person");
      const created = data.person as PersonWithCount;
      onPersonCreated(created);
      onChangeSelected([...selectedIds, created.id]);
      setQuery("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create person");
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-2.5">
      <label className="block text-xs font-semibold tracking-wider text-neutral uppercase">
        People Tagged ({selectedPeople.length})
      </label>

      {/* Selected Pills */}
      {selectedPeople.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedPeople.map((person) => (
            <span
              key={person.id}
              className="inline-flex items-center gap-1.5 rounded-full border border-primary/50 bg-primary/15 px-3 py-1 text-xs font-medium text-white"
            >
              <span>{person.name}</span>
              <span className="text-[11px] text-blue-300">{person.hangout_count}×</span>
              <button
                type="button"
                onClick={() => togglePerson(person.id)}
                className="rounded-full p-0.5 text-neutral transition hover:bg-white/10 hover:text-white"
                aria-label={`Remove ${person.name}`}
              >
                <X className="h-3 w-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      {/* Search + Quick-Create Input */}
      <div className="relative">
        <div className="flex items-center gap-2 rounded-xl border border-neutral/25 bg-black/60 px-3 py-2 focus-within:border-primary">
          <Search className="h-4 w-4 shrink-0 text-neutral" />
          <input
            type="text"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && trimmedQuery && !exactMatchExists && filteredPeople.length === 0) {
                e.preventDefault();
                void handleQuickCreate();
              } else if (e.key === "Escape") {
                setOpen(false);
              }
            }}
            placeholder="Type a name to tag or create a new person..."
            className="w-full bg-transparent text-sm text-white placeholder-neutral/60 focus:outline-none"
          />
          {open && (
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="text-xs text-neutral hover:text-white"
            >
              Done
            </button>
          )}
        </div>

        {open && (
          <div className="absolute z-30 mt-1.5 max-h-64 w-full overflow-y-auto rounded-xl border border-neutral/25 bg-slate-950 p-1.5 shadow-2xl">
            {trimmedQuery && !exactMatchExists && (
              <button
                type="button"
                disabled={creating}
                onClick={() => void handleQuickCreate()}
                className="mb-1 flex w-full items-center gap-2 rounded-lg bg-primary/15 px-3 py-2 text-left text-xs font-semibold text-blue-300 transition hover:bg-primary/25 disabled:opacity-50"
              >
                <UserPlus className="h-4 w-4" />
                <span>
                  {creating ? "Creating..." : `Create & tag "${trimmedQuery}"`}
                </span>
              </button>
            )}

            {filteredPeople.length === 0 ? (
              <p className="px-3 py-2 text-xs text-neutral">
                No matching people yet. Type a name above to create one.
              </p>
            ) : (
              filteredPeople.map((person) => {
                const isSelected = selectedSet.has(person.id);
                return (
                  <button
                    key={person.id}
                    type="button"
                    onClick={() => togglePerson(person.id)}
                    className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition ${
                      isSelected
                        ? "bg-primary/20 text-white"
                        : "text-neutral hover:bg-slate-900 hover:text-white"
                    }`}
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-4 w-4 items-center justify-center rounded border ${
                          isSelected
                            ? "border-primary bg-primary text-white"
                            : "border-neutral/40"
                        }`}
                      >
                        {isSelected && <Plus className="h-3 w-3 rotate-45" />}
                      </span>
                      <span className="font-medium text-white">{person.name}</span>
                      {person.note && (
                        <span className="text-[11px] text-neutral/75">· {person.note}</span>
                      )}
                    </div>
                    <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[11px] text-neutral">
                      {person.hangout_count}×
                    </span>
                  </button>
                );
              })
            )}
          </div>
        )}
      </div>

      {error && <p className="text-xs text-red-400">{error}</p>}
    </div>
  );
}
