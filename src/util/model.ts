import {CreateBoardRequest} from "../create-board";
import {ApiError} from "./errors";
import {v4 as uuidv4} from "uuid";

export class Board {
    public id: string;
    public bleId: string;
    public displayName: string;
    public description?: string;
    public brand: string;
    public routeId?: string;
    public setBy?: string;

    constructor(id: string, bleId: string, displayName: string, brand: string, description?: string, routeId?: string, setBy?: string) {
        this.id = id;
        this.bleId = bleId;
        this.displayName = displayName;
        this.description = description;
        this.brand = brand;
        this.routeId = routeId;
        this.setBy = setBy;
    }

    static fromRequest(request: CreateBoardRequest): Board {
        if (request.brand === 'MoonBoard') return MoonBoard.fromRequest(request);
        throw ApiError.badRequest(`Invalid board brand: ${request.brand}`)
    }
}

export class MoonBoard extends Board {
    public angle: number;
    public holdset: string;

    constructor(id: string, bleId: string, displayName: string, angle: number, holdset: string, description?: string) {
        super(id, bleId, displayName, 'MoonBoard', description);
        this.angle = angle;
        this.holdset = holdset;
    }

    static fromRequest(request: CreateBoardRequest): MoonBoard {
        return new MoonBoard(uuidv4(), request.bleId, request.displayName, request.angle, request.holdset, request.description);
    }
}

export interface Route {
    routeId: string;
    setBy: string;
}