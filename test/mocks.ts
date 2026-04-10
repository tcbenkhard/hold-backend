import {BoardService} from "../src/service/board-service";
import {vi} from "vitest";

export const mockBoardService = {
    createBoard: vi.fn(),
    resolve: vi.fn(),
    setRoute: vi.fn(),
    getBoard: vi.fn(),
} as unknown as BoardService;