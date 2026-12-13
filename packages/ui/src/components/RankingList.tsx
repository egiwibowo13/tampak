export type RankingListProps = {
  items: { label: string; value: number | null; text: string }[];
};

/** Names with their value and a bar relative to the largest. Plain HTML, so it is read as a list. */
export function RankingList({ items }: RankingListProps) {
  const largest = Math.max(1, ...items.map((i) => Math.abs(i.value ?? 0)));
  return (
    <ol className="m-0 flex list-none flex-col gap-3.5 p-0">
      {items.map((item) => (
        <li key={item.label}>
          <div className="flex justify-between gap-2 text-small">
            <span className="min-w-0 font-semibold break-words">{item.label}</span>
            <span className="flex-none font-mono text-mono">{item.text}</span>
          </div>
          <div aria-hidden="true" className="mt-1.5 h-2 rounded-pill bg-surface-200">
            <div
              className="h-2 rounded-pill bg-teal"
              style={{ width: `${(Math.abs(item.value ?? 0) / largest) * 100}%` }}
            />
          </div>
        </li>
      ))}
    </ol>
  );
}
