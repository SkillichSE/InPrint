export type Rating = { average: number; count: number };

/** Средняя оценка по каждому пользователю из плоского списка отзывов. */
export function ratingsByUser(rows: { about_id: string; rating: number }[]): Map<string, Rating> {
  const sums = new Map<string, { total: number; count: number }>();
  for (const { about_id, rating } of rows) {
    const s = sums.get(about_id) ?? { total: 0, count: 0 };
    s.total += rating;
    s.count += 1;
    sums.set(about_id, s);
  }
  return new Map([...sums].map(([id, s]) => [id, { average: s.total / s.count, count: s.count }]));
}
