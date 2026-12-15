type Item = { key: string; name: string; color: string };

/**
 * Swatch + name for each series, in the order given. Names use the text color, not the series color.
 * When `isSelected` is given, items it rejects are faded so the selected one stands out.
 */
export default function ChartLegend({ items, isSelected }: { items: Item[]; isSelected?: (item: Item) => boolean }) {
  return (
    <ul className="chart-legend" aria-label="Legend">
      {items.map((item) => (
        <li key={item.key} className={isSelected && !isSelected(item) ? "faded" : undefined}>
          <span className="swatch" aria-hidden="true" style={{ background: item.color }} />
          {item.name}
        </li>
      ))}
    </ul>
  );
}
