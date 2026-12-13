interface ResultColumn {
  key: string;
  label: string;
}

/** A read-only table of report figures. Every value is rendered as text. */
export function ResultTable({
  label,
  columns,
  rows,
}: {
  label: string;
  columns: ResultColumn[];
  rows: Record<string, string | number>[];
}) {
  return (
    <div className="panel overflow-x-auto">
      <table aria-label={label} className="w-full text-left text-sm">
        <thead className="text-muted border-line border-b">
          <tr>
            {columns.map((column) => (
              <th key={column.key} className="px-4 py-3 font-semibold">
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index} className="border-line border-b last:border-0">
              {columns.map((column) => (
                <td key={column.key} className="px-4 py-3">
                  {String(row[column.key] ?? '')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
