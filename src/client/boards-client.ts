import {Board, Route} from "../util/model";
import {DocumentClient} from "aws-sdk/clients/dynamodb";
import {CreateBoardRequest} from "../create-board";
import {ApiError} from "../util/errors";
import {SetRouteRequest} from "../set-route";

export class BoardsClient {
    private readonly docClient: DocumentClient;
    private readonly tableName: string;

    constructor(client: DocumentClient) {
        this.docClient = client
        this.tableName = process.env.BOARDS_TABLE_NAME || 'holds-boards';
    }

    async resolve(bleId: string): Promise<Board | null> {
        const result = await this.docClient.get({
            TableName: this.tableName,
            Key: { id: `ble#${bleId}` }
        }).promise();
        if (result.Item === undefined) return null;
        const boardId = result.Item?.boardId;
        return this.getBoard(boardId);
    }

    async getBoard(id: string): Promise<Board | null> {
        const result = await this.docClient.get({
            TableName: this.tableName,
            Key: { id: `board#${id}` }
        }).promise()
        if (result.Item === undefined) throw ApiError.notFound(`Board with id ${id} not found`);
        return {...result.Item, id: result.Item.id.replace("board#", "")} as Board;
    }

    async createBoard(request: CreateBoardRequest) {
        const board = Board.fromRequest(request);
        await Promise.all([
            this.docClient.put({
                TableName: this.tableName,
                Item: {
                    ...board,
                    id: `board#${board.id}`,
                }
            }).promise(),
            this.docClient.put({
                TableName: this.tableName,
                Item: {
                    id: `ble#${request.bleId}`,
                    boardId: board.id,
                }
            }).promise()
        ])
        return board
    }

    async setRoute(request: SetRouteRequest) {
        await this.docClient.put({
            TableName: this.tableName,
            Item: {
                id: `board#${request.boardId}#route`,
                routeId: request.routeId,
                setBy: request.setBy,
            }
        }).promise()
    }

    async unsetRoute(boardId: string) {
        await this.docClient.delete({
            TableName: this.tableName,
            Key: { id: `board#${boardId}#route` }
        }).promise()
    }

    async getRoute(boardId: string): Promise<Route | null> {
        const result = await this.docClient.get({
            TableName: this.tableName,
            Key: { id: `board#${boardId}#route` }
        }).promise()
        if (result.Item?.routeId === undefined) return null;
        return {
            routeId: result.Item.routeId,
            setBy: result.Item.setBy
        }
    }
}
