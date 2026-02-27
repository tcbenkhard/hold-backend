import {Board} from "../util/model";
import {BoardsClient} from "../client/boards-client";
import {ApiError} from "../util/errors";
import {CreateBoardRequest} from "../create-board";
import {Logger} from "@aws-lambda-powertools/logger";
import {SetRouteRequest} from "../set-route";
import {WsClient} from "../client/ws-client";
import {SSMClient} from "@aws-sdk/client-ssm";

export class BoardService {
    private logger: Logger;
    private ssmClient: SSMClient;

    constructor(private readonly boardsClient: BoardsClient) {
        this.logger = new Logger({serviceName: this.constructor.name});
        this.ssmClient = new SSMClient({});
    }

    async resolve(bleId: string): Promise<Board> {
        const board = await this.boardsClient.resolve(bleId)
        if (board === null) throw ApiError.notFound(`Board with BLE ID ${bleId} not found`)
        return board
    }

    async createBoard(request: CreateBoardRequest): Promise<Board> {
        const board = await this.boardsClient.createBoard(request)
        this.logger.info(`Created board ${board}`)
        return board
    }

    async setRoute(request: SetRouteRequest) {
        const board = await this.boardsClient.getBoard(request.boardId)
        if (board === null) throw ApiError.notFound(`Board with ID ${request.boardId} not found`)
        await this.boardsClient.setRoute(request)
    }
}