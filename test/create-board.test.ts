import {CreateBoardRequestSchema} from "../src/create-board";

const createRequest = {
    "bleId": "d969902c-b8c2-4b90-9b58-722de0d65922",
    "brand": "MoonBoard",
    "displayName": "My First Moonboard",
    "angle": 40,
    "holdset": "Masters 2019",
    "description": "This board was created through the API"
}

describe('create board', () => {
    it('Parse succesfully', () => {
        CreateBoardRequestSchema.parse(createRequest)
    })
})