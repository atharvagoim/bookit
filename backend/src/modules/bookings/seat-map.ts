/** Every row holds twelve, so adding seats to a show only adds rows and never renames a seat. */
export const SEATS_PER_ROW = 12;

/** Only films are shown in a hall with numbered seats; "theatre" is what the site calls Movies. */
export const hasSeatMap = (category: string) => category === 'theatre';

/** 0 is A, 25 is Z, then AA, AB and so on. */
function rowLabel(index: number): string {
  const letter = String.fromCharCode(65 + (index % 26));
  return index < 26 ? letter : rowLabel(Math.floor(index / 26) - 1) + letter;
}

export const rowsFor = (totalSeats: number) =>
  Array.from({ length: Math.ceil(totalSeats / SEATS_PER_ROW) }, (_, index) => ({
    label: rowLabel(index),
    seats: Math.min(SEATS_PER_ROW, totalSeats - index * SEATS_PER_ROW),
  }));

const parts = (seat: string) => {
  const [, row = '', number = ''] = /^([A-Z]+)-?(\d+)$/.exec(seat) ?? [];
  return { row, number: Number(number) };
};

/** Front to back, then left to right: A2 before A10 before B1 before AA1. */
export function bySeat(a: string, b: string): number {
  const [left, right] = [parts(a), parts(b)];
  return (
    left.row.length - right.row.length ||
    left.row.localeCompare(right.row) ||
    left.number - right.number
  );
}

/** True for a seat that exists in a hall of this size. */
export function isSeat(seat: string, totalSeats: number): boolean {
  const { row, number } = parts(seat);
  const found = rowsFor(totalSeats).find((r) => r.label === row);
  return found !== undefined && number >= 1 && number <= found.seats;
}
