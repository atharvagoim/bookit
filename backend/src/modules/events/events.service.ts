import type { Database } from '../../db/client.js';
import type { EventRow } from '../../db/schema.js';
import {
  conflict,
  notFound,
  PG_FOREIGN_KEY_VIOLATION,
  PG_UNIQUE_VIOLATION,
  pgErrorCode,
  validationError,
} from '../../shared/errors.js';
import type { Clock, Pagination } from '../../shared/validation.js';
import { coverUrls } from './covers.js';
import { EventCache } from './events.cache.js';
import * as repository from './events.repository.js';
import type { CreateEventInput, SearchQuery, UpdateEventInput } from './events.validators.js';

export function toEventDto(row: EventRow, cover: string | null = null) {
  const { createdAt: _createdAt, updatedAt: _updatedAt, eventDate, ...rest } = row;
  return { ...rest, eventDate: eventDate.toISOString(), cover };
}

const duplicateCode = (code: string) =>
  conflict('DUPLICATE_EVENT_CODE', `Event code ${code} is already in use`);

const futureDateRequired = () =>
  validationError([{ field: 'eventDate', message: 'The event date must be in the future' }]);

export class EventsService {
  constructor(
    private readonly db: Database,
    private readonly clock: Clock,
    private readonly cache: EventCache = new EventCache(),
  ) {}

  async search(query: SearchQuery) {
    const page = await this.cache.list(query, async () => {
      const { rows, total } = await repository.searchUpcoming(this.db, query, this.clock());
      const meta = { page: query.page, limit: query.limit, total };
      return { data: await this.withCovers(rows), meta };
    });
    return { ...page, data: await this.withLiveSeats(page.data) };
  }

  /** Cached events carry the seat count from when they were cached; this puts a recent one in. */
  private async withLiveSeats<T extends { id: string; availableSeats: number }>(found: T[]) {
    const ids = found.map((event) => event.id);
    const seats = await this.cache.seats(ids, () => repository.seatsLeft(this.db, ids));
    if (!seats) return found;
    return found.map((event) => ({
      ...event,
      availableSeats: seats[event.id] ?? event.availableSeats,
    }));
  }

  async listAll({ q, ...pagination }: Pagination & { q?: string }) {
    const { rows, total } = await repository.listAll(this.db, pagination, q);
    return { data: await this.withCovers(rows), meta: { ...pagination, total } };
  }

  private async withCovers(rows: EventRow[]) {
    const covers = await coverUrls(
      this.db,
      rows.map((row) => row.id),
    );
    return rows.map((row) => toEventDto(row, covers.get(row.id) ?? null));
  }

  async get(id: string) {
    const event = await this.cache.detail(id, async () => {
      const row = await repository.findById(this.db, id);
      if (!row) throw notFound('Event');
      return (await this.withCovers([row]))[0]!;
    });
    return (await this.withLiveSeats([event]))[0]!;
  }

  async create(input: CreateEventInput) {
    if (input.eventDate <= this.clock()) throw futureDateRequired();
    if (await repository.findByCode(this.db, input.eventCode)) throw duplicateCode(input.eventCode);
    const row = await this.guardUniqueCode(input.eventCode, () =>
      repository.insert(this.db, { ...input, availableSeats: input.totalSeats }),
    );
    await this.cache.changed();
    return toEventDto(row);
  }

  async update(id: string, input: UpdateEventInput) {
    const existing = await repository.findById(this.db, id);
    if (!existing) throw notFound('Event');

    const dateChanged =
      input.eventDate && input.eventDate.getTime() !== existing.eventDate.getTime();
    if (dateChanged && input.eventDate! <= this.clock()) throw futureDateRequired();

    if (input.eventCode && input.eventCode !== existing.eventCode) {
      if (await repository.findByCode(this.db, input.eventCode)) {
        throw duplicateCode(input.eventCode);
      }
    }
    const row = await this.guardUniqueCode(input.eventCode ?? existing.eventCode, () =>
      repository.update(this.db, id, input),
    );
    if (!row) throw notFound('Event');
    await this.cache.changed(id);
    return (await this.withCovers([row]))[0]!;
  }

  /** Events with booking history are kept, so booking records never lose their event. */
  async delete(id: string) {
    try {
      if (!(await repository.remove(this.db, id))) throw notFound('Event');
    } catch (error) {
      if (pgErrorCode(error) === PG_FOREIGN_KEY_VIOLATION) {
        throw conflict('EVENT_HAS_BOOKINGS', 'This event has bookings and cannot be deleted');
      }
      throw error;
    }
    await this.cache.changed(id);
  }

  async addSeats(id: string, seats: number) {
    const row = await repository.addSeats(this.db, id, seats);
    if (row) {
      await this.cache.changed(id);
      return (await this.withCovers([row]))[0]!;
    }
    if (!(await repository.findById(this.db, id))) throw notFound('Event');
    throw conflict('SEAT_LIMIT_EXCEEDED', 'That would exceed the maximum seats for one event');
  }

  /** The pre-check gives a friendly error; this catches the race the constraint stops. */
  private async guardUniqueCode<T>(code: string, write: () => Promise<T>): Promise<T> {
    try {
      return await write();
    } catch (error) {
      if (pgErrorCode(error) === PG_UNIQUE_VIOLATION) throw duplicateCode(code);
      throw error;
    }
  }
}
