import type { CausalEvent } from "../core/event.js";
import { createRootTimeline, type Timeline } from "../core/timeline.js";
import type { ProcessId } from "../core/vector-clock.js";

export interface Task {
  id: string;
  title: string;
  done: boolean;
  createdBy: string;
  updatedAt: number;
}

export interface BoardState {
  tasks: Record<string, Task>;
  order: string[];
}

export type BoardEvent =
  | { type: "add"; id: string; title: string; createdBy: string }
  | { type: "toggle"; id: string }
  | { type: "rename"; id: string; title: string }
  | { type: "remove"; id: string }
  | { type: "reorder"; order: string[] };

export const emptyBoard: BoardState = { tasks: {}, order: [] };

export function boardReducer(
  state: BoardState,
  event: CausalEvent<BoardEvent>
): BoardState {
  const p = event.payload;
  switch (p.type) {
    case "add": {
      if (state.tasks[p.id]) return state;
      return {
        tasks: {
          ...state.tasks,
          [p.id]: {
            id: p.id,
            title: p.title,
            done: false,
            createdBy: p.createdBy,
            updatedAt: event.wallTime ?? Date.now(),
          },
        },
        order: [...state.order, p.id],
      };
    }
    case "toggle": {
      const t = state.tasks[p.id];
      if (!t) return state;
      return {
        ...state,
        tasks: {
          ...state.tasks,
          [p.id]: { ...t, done: !t.done, updatedAt: event.wallTime ?? Date.now() },
        },
      };
    }
    case "rename": {
      const t = state.tasks[p.id];
      if (!t) return state;
      return {
        ...state,
        tasks: {
          ...state.tasks,
          [p.id]: { ...t, title: p.title, updatedAt: event.wallTime ?? Date.now() },
        },
      };
    }
    case "remove": {
      if (!state.tasks[p.id]) return state;
      const { [p.id]: _, ...rest } = state.tasks;
      return {
        tasks: rest,
        order: state.order.filter((id) => id !== p.id),
      };
    }
    case "reorder": {
      const valid = p.order.filter((id) => state.tasks[id]);
      const missing = state.order.filter((id) => !valid.includes(id));
      return { ...state, order: [...valid, ...missing] };
    }
    default:
      return state;
  }
}

export function createBoard(
  processId: ProcessId,
  name = "main"
): Timeline<BoardState, BoardEvent> {
  return createRootTimeline({
    name,
    processId,
    initialState: emptyBoard,
    reducer: boardReducer,
  });
}
